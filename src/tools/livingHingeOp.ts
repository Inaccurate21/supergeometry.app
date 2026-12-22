// Living hinge as a tool: tap the plate's flat face; the band runs across its middle, the slots along its longer
// side (Turn: the other way); how wide the band, the slots' length, bridge, row spacing and cut width.
import type { LivingHingeFeature, PlaneDef, Vec3 } from "../doc/types";
import { add, cross, dot, norm, scale, sub } from "../geom";
import type { PanelItem } from "../ui/ui";
import { FeatureOp, type Slot } from "./featureOp";
import { kerfFault, kerfPlan } from "../kernel/livingHinge";
import type { AppContext } from "./tool";

export class LivingHingeOp extends FeatureOp<LivingHingeFeature> {
  readonly id = "livingHinge";
  /** The face picked: its plane and its outline's points (to size the band from). */
  private face: { plane: PlaneDef; pts: Vec3[] } | null = null;

  constructor(app: AppContext, existing?: LivingHingeFeature) {
    super(app, { ...app.store.newIdentity("livingHinge", "Living Hinge"), type: "livingHinge", body: "", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, length: 0, width: 20, slot: 15, bridge: 3, pitch: 2, kerf: 0.4 }, existing);
    const slot: Slot = {
      label: "Plate face",
      describe: () => (this.feature.body ? "Face" : "Tap the plate's flat face"),
      filled: () => !!this.feature.body && this.feature.length > 0,
      pick: { profiles: false, planes: false, axes: false },
      rejectHint: "Tap a flat face of the plate",
      accept: (hit) => {
        if (hit.kind !== "face") return false;
        const b = app.view.body(hit.body);
        const info = b?.faces[hit.face];
        if (!b || !info?.plane) return false;
        const pts: Vec3[] = [];
        for (const g of b.faceGroups) {
          if (g.face !== hit.face) continue;
          for (let i = g.start; i < g.start + g.count; i++) {
            const v = b.indices[i] * 3;
            pts.push([b.positions[v], b.positions[v + 1], b.positions[v + 2]]);
          }
        }
        this.face = { plane: info.plane, pts };
        this.feature.body = hit.body;
        // The plate's thickness: how far its body goes behind the face.
        const n = norm(info.plane.normal);
        let deep = 0;
        for (let i = 0; i < b.positions.length; i += 3) deep = Math.max(deep, -dot(sub([b.positions[i], b.positions[i + 1], b.positions[i + 2]], info.plane.origin), n));
        this.feature.thick = Math.round(deep * 1000) / 1000;
        if (this.feature.mode === "kerfs") this.feature.skin = Math.min(this.feature.skin ?? 1.5, Math.round(this.feature.thick * 0.25 * 100) / 100);
        this.place(this.longSide(info.plane, pts));
        return true;
      },
    };
    this.slots = [slot];
  }

  /** The face's in-plane direction it is longest along (its X, or its Y). */
  private longSide(p: PlaneDef, pts: Vec3[]): Vec3 {
    const X = norm(p.xDir);
    const Y = cross(norm(p.normal), X);
    const span = (d: Vec3) => {
      const s = pts.map((q) => dot(q, d));
      return Math.max(...s) - Math.min(...s);
    };
    return span(X) >= span(Y) ? X : Y;
  }

  /** The band put across the face's middle, its slots along `along`; its length the face's there. */
  private place(along: Vec3): void {
    if (!this.face) return;
    const n = norm(this.face.plane.normal);
    const X = norm(along);
    const Y = cross(n, X);
    const us = this.face.pts.map((q) => dot(sub(q, this.face!.plane.origin), X));
    const vs = this.face.pts.map((q) => dot(sub(q, this.face!.plane.origin), Y));
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    const f = this.feature;
    f.plane = { origin: add(this.face.plane.origin, add(scale(X, (u0 + u1) / 2), scale(Y, (v0 + v1) / 2))), xDir: X, normal: n };
    f.length = Math.round((u1 - u0) * 1000) / 1000;
    f.width = Math.min(f.width, Math.round((v1 - v0) * 0.8 * 100) / 100);
    f.slot = Math.min(f.slot, Math.max(1, Math.round((f.length - 2 * f.bridge) * 0.45 * 100) / 100));
  }

  protected hint(): string {
    if (this.feature.mode === "kerfs") return "Tap the inside face of the plate (the side the bend closes on): grooves across it, short of the far face, let it bend round the radius.";
    return "Tap the plate's flat face: rows of slots across its middle let it bend there. Turn: the slots the other way.";
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const mode: PanelItem = {
      type: "choice",
      label: "Kind",
      value: f.mode ?? "slots",
      options: [
        { id: "slots", label: "Slots through (laser)" },
        { id: "kerfs", label: "Grooves for a bend (kerfs)" },
      ],
      onChange: (id) => {
        f.mode = id === "kerfs" ? "kerfs" : undefined;
        if (f.mode === "kerfs") {
          f.angle = f.angle ?? 90;
          f.radius = f.radius ?? 50;
          f.spacing = f.spacing ?? 10;
          f.skin = f.skin ?? Math.min(1.5, Math.round((f.thick ?? 6) * 0.25 * 100) / 100);
          f.kerf = f.kerf < 1 ? 3 : f.kerf;
        }
        this.render();
        this.update();
      },
    };
    if (f.mode === "kerfs") {
      const spec = { thick: f.thick ?? 0, skin: f.skin ?? 0, kerf: f.kerf, angle: f.angle ?? 90, radius: f.radius ?? 0, spacing: f.spacing };
      let info = kerfFault(spec) ?? "";
      if (!info)
        try {
          const k = kerfPlan(spec);
          info = `${k.count} grooves ${+k.depth.toFixed(2)} mm deep, every ${+k.pitch.toFixed(2)} mm; band ${+k.width.toFixed(1)} mm wide`;
        } catch (e) {
          info = e instanceof Error ? e.message : String(e);
        }
      return [
        mode,
        this.num("Bend angle", "angle", "angle", { min: 1 }),
        this.num("Inside radius", "radius", "length", { min: 0 }),
        this.num("Wood left", "skin", "length", { min: 0.1 }),
        this.num("Groove width (blade)", "kerf", "length", { min: 0.1 }),
        this.num("At most apart (0: fewest)", "spacing", "length", { min: 0 }),
        { type: "chips", label: "Grooves", chips: [], empty: info },
        { type: "button", label: "Turn 90°", icon: "rotateAxis", onClick: () => (this.face && this.place(cross(norm(f.plane.normal), norm(f.plane.xDir))), this.render(), this.update()) },
      ];
    }
    return [
      mode,
      this.num("Band width", "width", "length", { min: 0.1 }),
      this.num("Slot length", "slot", "length", { min: 0.1 }),
      this.num("Bridge", "bridge", "length", { min: 0.1 }),
      this.num("Row spacing", "pitch", "length", { min: 0.1 }),
      this.num("Cut width", "kerf", "length", { min: 0.01 }),
      this.num("Band length", "length", "length", { min: 0.1 }),
      {
        type: "button",
        label: "Turn 90°",
        icon: "rotateAxis",
        onClick: () => {
          if (!this.face) return;
          this.place(cross(norm(f.plane.normal), norm(f.plane.xDir)));
          this.render();
          this.update();
        },
      },
    ];
  }
}
