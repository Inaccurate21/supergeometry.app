// Hole: a screw's hole in a flat face, by the screw's size.
//
// A hole for an M3 screw was a sketch, a circle, knowing that 3.4 is
// the size that lets it through, a cut - and a second circle for the head. Here: tap the face where the screw goes,
// choose the screw and the head. Every size it fills in can be typed over. (Where it is and how it is moved: placedOp.ts.)

import type { FaceRef, HoleFeature, Vec3 } from "../doc/types";
import { headSizes, holeFor, holeScrew, screwSize, SCREW_SIZES, sinkDepth } from "../doc/holeSizes";
import { dot, roundSig } from "../geom";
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
let lastHole: Pick<HoleFeature, "size" | "diameter" | "head" | "headDiameter" | "headDepth" | "through" | "all" | "depth"> | null = null;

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
    const what = `${screw ? `${screw} hole` : `Hole ${fmtLen(f.diameter)} across`}${f.head === "none" ? "" : `, ${f.head}`}${f.through ? ", right through" : `, ${fmtLen(f.depth)} deep`}${f.all ? ", all bodies in its way" : ""}`;
    return `${what}. ${this.where()}`;
  }

  protected ready(): boolean {
    return this.feature.diameter > 0;
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const items: PanelItem[] = [
      { type: "choice", label: "Screw", list: true, options: [...SCREW_SIZES.map((s) => ({ id: s.name, label: s.name })), { id: "", label: "Other" }], value: f.size ?? "", onChange: (id) => this.setScrew(id) },
      this.num("Diameter", "diameter", "length", { min: 0.01, onInput: () => this.changed() }),
      { type: "choice", label: "Head", options: HEADS, value: f.head, onChange: (id) => this.setHead(id as Head) },
    ];
    if (f.head !== "none") items.push(this.num("Head diameter", "headDiameter", "length", { min: 0.01, onInput: () => this.changed() }));
    if (f.head === "counterbore") items.push(this.num("Head depth", "headDepth", "length", { min: 0.01, onInput: () => this.changed() }));
    items.push({ type: "toggle", label: "Through", value: f.through, onChange: (v) => ((f.through = v), this.changed(true)) });
    if (!f.through) items.push(this.num("Depth", "depth", "length", { min: 0.01, onInput: () => this.changed() }));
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
    lastHole = { ...(f.size ? { size: f.size } : {}), diameter: f.diameter, head: f.head, headDiameter: f.headDiameter, headDepth: f.headDepth, through: f.through, ...(f.all ? { all: true } : {}), depth: f.depth };
    if (panel) this.render();
    this.update();
    if (!panel) this.setHint();
  }
}

