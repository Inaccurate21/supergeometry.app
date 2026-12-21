// Hole: a screw's hole in a flat face, by the screw's size.
//
// A hole for an M3 screw was a sketch, a circle, knowing that 3.4 is
// the size that lets it through, a cut - and a second circle for the head. Here: tap the face where the screw goes,
// choose the screw and the head. Every size it fills in can be typed over. (Where it is and how it is moved: placedOp.ts.)

import type { FaceRef, HoleFeature, Vec3 } from "../doc/types";
import { headSizes, holeFor, holeScrew, screwSize, SCREW_SIZES, sinkDepth } from "../doc/holeSizes";
import { dot, roundSig } from "../geom";
import { DOWEL_SIZES, threadSize, THREAD_SIZES } from "../kernel/threads";
import type { PanelItem } from "../ui/ui";
import { UNIT_MM, fmtLen, units } from "../units";
import { PlacedOp } from "./placedOp";
import type { AppContext } from "./tool";

type Head = HoleFeature["head"];
const HEADS: { id: Head; label: string }[] = [
  { id: "none", label: "None" },
  { id: "counterbore", label: "Counterbore" },
  { id: "countersink", label: "Countersink" },
];

/** The hole made last: the next one starts as the same screw, head and depth (four of them are one choice, not four). */
let lastHole: Pick<HoleFeature, "size" | "diameter" | "head" | "headDiameter" | "headDepth" | "through" | "depth" | "chamfer" | "tipAngle" | "fit" | "thread" | "all"> | null = null;

const FITS: { id: NonNullable<HoleFeature["fit"]>; label: string }[] = [
  { id: "clearance", label: "Screw through" },
  { id: "tap", label: "Tapped thread" },
  { id: "dowel", label: "Dowel pin" },
];

export class HoleOp extends PlacedOp<HoleFeature> {
  readonly id = "hole";

  constructor(app: AppContext, face: FaceRef, at: Vec3, tolPx = 12, existing?: HoleFeature) {
    const size = screwSize("M3")!;
    // (10 mm deep to start, 0.4 in in an inch project: it was 10 mm there too, 0.394 in.)
    super(app, { ...app.store.newIdentity("hole"), type: "hole", face, at, ...(lastHole ?? { ...holeFor(size, "none"), head: "none", through: true, depth: roundSig(10, 1) }) }, tolPx, existing);
    // A face too small for that screw (the end of a thin rod): the largest screw that fits it, to start with. (It
    // opened on the warning that the hole is as wide as the face, before anything was typed or picked.)
    const f = this.feature;
    const width = existing || !screwSize(f.size) ? 0 : this.faceWidth();
    const across = (s: { diameter: number; headDiameter: number }) => (f.head === "none" ? s.diameter : Math.max(s.diameter, s.headDiameter));
    if (width > 0 && across(f) >= width) {
      const fits = SCREW_SIZES.filter((s) => across(holeFor(s, f.head)) < width);
      Object.assign(f, holeFor(fits[fits.length - 1] ?? SCREW_SIZES[0], f.head));
    }
  }

  /** The hole's own wall is round about where it is. */
  protected madeAt(): Vec3 | null {
    const f = this.feature;
    // (On its axis: the middle of a part of the wall is off it, and a hole whose wall a thread had cut into rings moved
    // a twentieth of an inch sideways each time it was opened and closed.)
    const g = this.app.view.body(f.face.body)?.faces.find((g) => g.step === f.id && g.round?.hole && Math.abs(dot(g.normal, this.out)) < 0.01);
    return g ? (g.axis ?? g.center) : null;
  }

  protected hint(): string {
    const f = this.feature;
    const screw = holeScrew(f);
    const kind = f.fit === "tap" && f.thread ? `${f.thread.name} tapped hole (drill ${fmtLen(f.diameter)})` : f.fit === "dowel" ? `Hole for a ${fmtLen(f.diameter)} dowel pin (H7)` : screw ? `${screw} hole` : `Hole ${fmtLen(f.diameter)} across`;
    const what = `${kind}${f.head === "none" ? "" : `, ${f.head}`}${f.through ? ", right through" : `, ${fmtLen(f.depth)} deep`}${f.all ? ", all bodies in its way" : ""}`;
    return `${what}. ${this.where()}`;
  }

  protected ready(): boolean {
    return this.feature.diameter > 0;
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const fit = f.fit ?? "clearance";
    const items: PanelItem[] = [
      { type: "choice", label: "Hole for", options: FITS, value: fit, onChange: (id) => this.setFit(id as NonNullable<HoleFeature["fit"]>) },
      fit === "tap"
        ? { type: "choice", label: "Thread", list: true, options: THREAD_SIZES.map((s) => ({ id: s.name, label: `${s.name} (drill ${s.tap})` })), value: f.thread?.name ?? "", onChange: (id) => this.setThread(id) }
        : fit === "dowel"
          ? { type: "choice", label: "Pin", list: true, options: [...DOWEL_SIZES.map((d) => ({ id: String(d), label: `Ø${d}` })), { id: "", label: "Other" }], value: DOWEL_SIZES.includes(f.diameter) ? String(f.diameter) : "", onChange: (id) => id && ((f.diameter = Number(id)), this.setExpr("diameter", null), this.changed(true)) }
          : { type: "choice", label: "Screw", list: true, options: [...SCREW_SIZES.map((s) => ({ id: s.name, label: s.name })), { id: "", label: "Other" }], value: f.size ?? "", onChange: (id) => this.setScrew(id) },
      this.num("Diameter", "diameter", "length", { min: 0.01, onInput: () => this.changed() }),
      { type: "choice", label: "Head", options: HEADS, value: f.head, onChange: (id) => this.setHead(id as Head) },
    ];
    if (f.head !== "none") items.push(this.num("Head diameter", "headDiameter", "length", { min: 0.01, onInput: () => this.changed() }));
    if (f.head === "counterbore") items.push(this.num("Head depth", "headDepth", "length", { min: 0.01, onInput: () => this.changed() }));
    // As Fusion's: a chamfer round the mouth, and a blind hole's drill point.
    if (f.head !== "countersink") items.push(this.num("Mouth chamfer", "chamfer", "length", { min: 0, onInput: () => this.changed() }));
    items.push({ type: "toggle", label: "Through", value: f.through, onChange: (v) => ((f.through = v), this.changed(true)) });
    if (!f.through) {
      items.push(this.num("Depth", "depth", "length", { min: 0.01, onInput: () => this.changed() }));
      items.push({ type: "choice", label: "Bottom", options: [{ id: "flat", label: "Flat" }, { id: "drill", label: "Drill point" }], value: f.tipAngle ? "drill" : "flat", onChange: (id) => ((f.tipAngle = id === "drill" ? 118 : 0), this.changed(true)) });
      if (f.tipAngle) items.push(this.num("Point angle", "tipAngle", "angle", { min: 1, onInput: () => this.changed() }));
    }
    // (Only where there is another body to drill: one part alone has nothing to ask.)
    if (f.all || this.app.view.bodyList.length > 1) items.push({ type: "toggle", label: "All bodies", value: !!f.all, onChange: (v) => (v ? (f.all = true) : delete f.all, this.changed(true)) });
    return items;
  }

  private setScrew(name: string): void {
    const f = this.feature;
    const size = screwSize(name);
    if (size) Object.assign(f, holeFor(size, f.head));
    else delete f.size;
    this.fitDepth();
    // (Sizes from the table: no longer what a formula typed for the last screw said.)
    for (const k of ["diameter", "headDiameter", "headDepth"]) this.setExpr(k, null);
    this.changed(true);
  }

  /** What the hole is for: each starts at its first size (a tapped M6, a 6 mm pin) or the screw it had. */
  private setFit(fit: NonNullable<HoleFeature["fit"]>): void {
    const f = this.feature;
    f.fit = fit === "clearance" ? undefined : fit;
    if (fit === "tap") return this.setThread(f.thread?.name ?? "M6");
    delete f.thread;
    if (fit === "dowel") {
      delete f.size;
      f.diameter = DOWEL_SIZES.includes(f.diameter) ? f.diameter : 6;
      this.setExpr("diameter", null);
      this.changed(true);
    } else this.setScrew(f.size ?? "M3");
  }

  private setThread(name: string): void {
    const f = this.feature;
    const t = threadSize(name);
    if (!t) return;
    f.fit = "tap";
    f.thread = { name: t.name, pitch: t.pitch };
    delete f.size;
    f.diameter = t.tap;
    this.setExpr("diameter", null);
    this.fitDepth();
    this.changed(true);
  }

  private setHead(head: Head): void {
    const f = this.feature;
    f.head = head;
    if (head !== "none") {
      const made = headSizes(f, head);
      f.headDiameter = made.headDiameter;
      f.headDepth = made.headDepth;
      for (const k of ["headDiameter", "headDepth"]) this.setExpr(k, null);
    }
    this.fitDepth();
    this.changed(true);
  }

  /** A hole to a depth goes deeper than the recess for its head (choosing a bigger screw made it "too shallow"). */
  private fitDepth(): void {
    const f = this.feature;
    if (f.through || f.head === "none") return;
    const recess = f.head === "counterbore" ? f.headDepth : sinkDepth(f);
    if (f.depth > recess) return;
    // (To a whole mm, or a hundredth of an inch: in an inch project it was whole mm, 0.709 in.)
    const k = UNIT_MM[units()];
    const step = Math.pow(10, Math.floor(Math.log10(1 / k) + 1e-9)) * k;
    f.depth = Math.ceil((recess + f.diameter) / step - (k === 1 ? 0 : 1e-9)) * step;
    // (No longer what a formula for it said: kept, the formula's depth came back at the tick, too shallow for the head.)
    this.setExpr("depth", null);
  }

  private changed(panel = false): void {
    const f = this.feature;
    // (A diameter typed over a tapped hole's drill: no longer that thread's.)
    if (f.fit === "tap" && f.thread && Math.abs((threadSize(f.thread.name)?.tap ?? 0) - f.diameter) > 1e-9) delete f.thread;
    lastHole = { ...(f.size ? { size: f.size } : {}), ...(f.fit ? { fit: f.fit } : {}), ...(f.thread ? { thread: f.thread } : {}), diameter: f.diameter, head: f.head, headDiameter: f.headDiameter, headDepth: f.headDepth, through: f.through, ...(f.all ? { all: true } : {}), depth: f.depth, chamfer: f.chamfer, tipAngle: f.tipAngle };
    if (panel) this.render();
    this.update();
    if (!panel) this.setHint();
  }
}

