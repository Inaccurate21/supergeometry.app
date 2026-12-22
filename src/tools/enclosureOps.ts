// The enclosure tools: what a printed case needs beyond its walls.
//
// Boss: a post for a screw, by the screw's size, with ribs round its foot. Snap Fit: a springy hook, and the slot
// it springs into. (Both are put down on a flat face and moved like a hole: placedOp.ts.) Lip: a raised band along
// a rim, and the groove for it in the other half. Rib: lines of a sketch made a thin wall.

import { settings } from "../settings";
import type { BossFeature, FaceRef, FillCavityFeature, LipFeature, PathRef, PocketFeature, RibFeature, SnapFeature, Vec3 } from "../doc/types";
import { POCKET_SIZES, pocketSize } from "../doc/pocketSizes";
import { BOSS_SIZES, bossFor, bossSize } from "../doc/bossSizes";
import { dot, sub } from "../geom";
import type { PanelItem } from "../ui/ui";
import { fmtLen } from "../units";
import { FeatureOp } from "./featureOp";
import { PlacedOp } from "./placedOp";
import { facesSlot, pathSlot } from "./slots";
import { goneRefs, type AppContext } from "./tool";

// ------------------------------------------------------------------ boss

const FITS: { id: BossFeature["fit"]; label: string }[] = [
  { id: "screw", label: "Screw" },
  { id: "insert", label: "Heat-set insert" },
];

/** The boss made last: the next starts the same (a case has four of them). */
let lastBoss: Omit<BossFeature, "id" | "name" | "type" | "face" | "at" | "around" | "centered" | "from" | "exprs" | "suppressed" | "rolledBack"> | null = null;

export class BossOp extends PlacedOp<BossFeature> {
  readonly id = "boss";

  constructor(app: AppContext, face: FaceRef, at: Vec3, tolPx = 12, existing?: BossFeature) {
    const start = { ...bossFor(bossSize("M3")!, "screw"), fit: "screw" as const, height: 10, holeDepth: 8, ribs: 0, ribThickness: 1.2, ribReach: 4 };
    super(app, { ...app.store.newIdentity("boss"), type: "boss", face, at, ...(lastBoss ?? start) }, tolPx, existing);
    // The first boss follows the face's size, as a round or a shell does: an M3 post 10 tall on a face of a hand's
    // width, a smaller screw where the face is too narrow for it (it overhung every edge of a small part), a bigger one
    // on a face many times wider; its height and hole as the M3's are to its post (no taller than the face is wide). (It was an M3 on a 5 mm part and on
    // a 500 mm one alike.)
    const width = existing || lastBoss ? 0 : this.faceWidth();
    if (width > 0) {
      const posts = BOSS_SIZES.map((s) => bossFor(s, "screw"));
      const m3 = posts.find((p) => p.size === "M3")!;
      const big = posts.filter((p) => p.diameter <= width / 12);
      const small = posts.filter((p) => p.diameter <= width / 2);
      // (Narrower than the smallest screw's post: a post of no screw size, most of the face wide.)
      const tiny = { diameter: Number((width * 0.8).toPrecision(2)), hole: Number((width * 0.25).toPrecision(2)) };
      const pick = big.length && big[big.length - 1].diameter > m3.diameter ? big[big.length - 1] : m3.diameter <= width / 2 ? m3 : (small[small.length - 1] ?? (posts[0].diameter < width ? posts[0] : tiny));
      const height = Number(Math.min(pick.diameter * (10 / m3.diameter), width).toPrecision(1));
      if (pick === tiny) delete this.feature.size;
      Object.assign(this.feature, pick, { height, holeDepth: Math.round(height * 8) / 10 });
    }
  }

  /** Its hole's wall is round about where it is (the post's own wall too, while no rib cuts it in pieces). */
  protected madeAt(): Vec3 | null {
    const f = this.feature;
    const faces = this.app.view.body(f.face.body)?.faces.filter((g) => g.step === f.id && !!g.round && Math.abs(dot(g.normal, this.out)) < 0.01) ?? [];
    const g = faces.find((g) => g.round!.hole) ?? (f.ribs > 0 ? undefined : faces[0]);
    // (On its axis, as a hole's: see HoleOp.)
    return g ? (g.axis ?? g.center) : null;
  }

  protected hint(): string {
    const f = this.feature;
    const what = `${f.size ? `${f.size} boss` : "Boss"} ${fmtLen(f.diameter)} across, ${fmtLen(f.height)} tall${f.hole > 0 ? `, a ${fmtLen(f.hole)} hole for ${f.fit === "insert" ? "a heat-set insert" : "the screw"}` : ""}${f.ribs > 0 ? `, ${f.ribs} rib${f.ribs > 1 ? "s" : ""}` : ""}`;
    return `${what}. ${this.where()}`;
  }

  protected ready(): boolean {
    return this.feature.diameter > 0 && this.feature.height > 0;
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const items: PanelItem[] = [
      { type: "choice", label: "Screw", list: true, options: [...BOSS_SIZES.map((s) => ({ id: s.name, label: s.name })), { id: "", label: "Other" }], value: f.size ?? "", onChange: (id) => this.setScrew(id, f.fit) },
      { type: "choice", label: "For", options: FITS, value: f.fit, onChange: (id) => this.setScrew(f.size ?? "", id as BossFeature["fit"]) },
      this.num("Height", "height", "length", { min: 0.01, onInput: () => this.changed() }),
      this.num("Diameter", "diameter", "length", { min: 0.01, onInput: () => this.changed() }),
      this.num("Hole", "hole", "length", { min: 0, onInput: () => this.changed() }),
    ];
    if (f.hole > 0) items.push(this.num("Hole depth", "holeDepth", "length", { min: 0.01, onInput: () => this.changed() }));
    items.push(this.num("Ribs", "ribs", "int", { min: 0, onInput: () => this.changed(true) }));
    if (f.ribs > 0) {
      items.push(this.num("Rib thickness", "ribThickness", "length", { min: 0.01, onInput: () => this.changed() }));
      items.push(this.num("Rib length", "ribReach", "length", { min: 0.01, onInput: () => this.changed() }));
    }
    return items;
  }

  private setScrew(name: string, fit: BossFeature["fit"]): void {
    const f = this.feature;
    f.fit = fit;
    const size = bossSize(name);
    if (size) Object.assign(f, bossFor(size, fit));
    else delete f.size;
    // (Sizes from the table: no longer what a formula typed for the last screw said.)
    for (const k of ["diameter", "hole"]) this.setExpr(k, null);
    this.changed(true);
  }

  private changed(panel = false): void {
    const f = this.feature;
    f.ribs = Math.max(0, Math.min(8, Math.round(f.ribs || 0)));
    lastBoss = { ...(f.size ? { size: f.size } : {}), fit: f.fit, diameter: f.diameter, height: f.height, hole: f.hole, holeDepth: f.holeDepth, ribs: f.ribs, ribThickness: f.ribThickness, ribReach: f.ribReach };
    if (panel) this.render();
    this.update();
    if (!panel) this.setHint();
  }
}

// ------------------------------------------------------------------ snap fit

const KINDS: { id: SnapFeature["kind"]; label: string }[] = [
  { id: "hook", label: "Hook" },
  { id: "slot", label: "Slot" },
];

/** The sizes used last: a slot made after a hook is that hook's slot. */
let lastSnap: Required<Pick<SnapFeature, "length" | "width" | "thickness" | "overhang" | "hookHeight" | "clearance">> | null = null;
const SNAP_START = { length: 8, width: 5, thickness: 1.6, overhang: 1.2, hookHeight: 2, clearance: 0.2 };

export class SnapOp extends PlacedOp<SnapFeature> {
  readonly id = "snap";

  constructor(app: AppContext, face: FaceRef, at: Vec3, tolPx = 12, existing?: SnapFeature) {
    super(app, { ...app.store.newIdentity("snap"), type: "snap", face, at, kind: "hook", angle: 0, ...(lastSnap ?? { ...SNAP_START, clearance: settings.value.printPlay }) }, tolPx, existing);
  }

  protected hint(): string {
    const f = this.feature;
    const what =
      f.kind === "hook"
        ? `A hook ${fmtLen(f.length ?? 0)} up the arm, sticking out ${fmtLen(f.overhang)}. Turn sets which way it faces`
        : `The slot for a hook ${fmtLen(f.width)} wide and ${fmtLen(f.hookHeight)} tall, ${fmtLen(f.clearance)} of room all round. Turn sets which way it lies`;
    return `${what}. ${this.where()}`;
  }

  protected ready(): boolean {
    const f = this.feature;
    return f.width > 0 && f.hookHeight > 0 && f.overhang > 0;
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const items: PanelItem[] = [{ type: "choice", label: "Make", options: KINDS, value: f.kind, lead: true, onChange: (id) => this.setKind(id as SnapFeature["kind"]) }];
    if (f.kind === "hook") items.push(this.num("Length", "length", "length", { min: 0.01, onInput: () => this.changed() }), this.num("Thickness", "thickness", "length", { min: 0.01, onInput: () => this.changed() }));
    items.push(
      this.num("Width", "width", "length", { min: 0.01, onInput: () => this.changed() }),
      this.num("Hook height", "hookHeight", "length", { min: 0.01, onInput: () => this.changed() }),
      this.num("Overhang", "overhang", "length", { min: 0.01, onInput: () => this.changed() }),
    );
    if (f.kind === "slot") {
      items.push(this.num("Clearance", "clearance", "length", { min: 0, onInput: () => this.changed() }));
      items.push({ type: "toggle", label: "Through", value: !!f.through, onChange: (v) => ((f.through = v), this.changed(true)) });
    }
    items.push(this.num("Turn", "angle", "angle", { onInput: () => this.changed() }));
    // (On a diagonal, 45 or 135..., it goes 90 on: from 45 it went to 180.)
    const turn90 = (a: number) => (Math.abs(a / 45 - Math.round(a / 45)) < 1e-9 ? (Math.round(a / 45) * 45 + 90) % 360 : ((Math.round(a / 90) + 1) * 90) % 360);
    items.push({ type: "button", label: "Turn 90°", icon: "rotateAxis", onClick: () => ((f.angle = turn90(f.angle)), this.setExpr("angle", null), this.changed(true)) });
    return items;
  }

  /** The arm's sizes (and their formulas) while a slot is being made: back if it is made a hook again. */
  private arm: { length?: number; thickness?: number; exprs: Record<string, string> } | null = null;

  /**
   * Hook or slot. A slot has no arm: the hook's length and thickness go from it (kept, they were saved with the slot
   * though they did nothing), and a hook is never through.
   */
  private setKind(kind: SnapFeature["kind"]): void {
    const f = this.feature;
    if (kind === f.kind) return;
    const keys = ["length", "thickness"] as const;
    if (kind === "slot") {
      this.arm = { length: f.length, thickness: f.thickness, exprs: Object.fromEntries(keys.flatMap((k) => (f.exprs?.[k] ? [[k, f.exprs[k]]] : []))) };
      for (const k of keys) (delete f[k], this.setExpr(k, null));
    } else {
      f.length = f.length ?? this.arm?.length ?? lastSnap?.length ?? SNAP_START.length;
      f.thickness = f.thickness ?? this.arm?.thickness ?? lastSnap?.thickness ?? SNAP_START.thickness;
      for (const k of keys) if (this.arm?.exprs[k]) this.setExpr(k, this.arm.exprs[k]);
      delete f.through;
    }
    f.kind = kind;
    this.changed(true);
  }

  private changed(panel = false): void {
    const f = this.feature;
    lastSnap = { length: f.length ?? this.arm?.length ?? lastSnap?.length ?? SNAP_START.length, width: f.width, thickness: f.thickness ?? this.arm?.thickness ?? lastSnap?.thickness ?? SNAP_START.thickness, overhang: f.overhang, hookHeight: f.hookHeight, clearance: f.clearance };
    if (panel) this.render();
    this.update();
    if (!panel) this.setHint();
  }
}

// ------------------------------------------------------------------ insert pocket

const POCKET_KINDS: { id: PocketFeature["kind"]; label: string }[] = [
  { id: "hex", label: "Hex nut" },
  { id: "square", label: "Square nut" },
  { id: "round", label: "Magnet" },
];

/** The pocket made last: the next starts the same (a lid has four magnets). */
let lastPocket: Pick<PocketFeature, "kind" | "size" | "width" | "depth" | "clearance" | "angle" | "slot" | "hole"> | null = null;

/** Insert Pocket: a pocket for a nut or a magnet, on a flat face, put down and moved like a hole. */
export class PocketOp extends PlacedOp<PocketFeature> {
  readonly id = "pocket";

  constructor(app: AppContext, face: FaceRef, at: Vec3, tolPx = 12, existing?: PocketFeature) {
    const m3 = pocketSize("hex", "M3")!;
    const start = { kind: "hex" as const, size: "M3", width: m3.width, depth: m3.height, clearance: settings.value.printPlay, angle: 0, slot: 0, hole: 0 };
    super(app, { ...app.store.newIdentity("pocket"), type: "pocket", face, at, ...(lastPocket ?? start) }, tolPx, existing);
  }

  protected hint(): string {
    const f = this.feature;
    const what = `${f.kind === "round" ? "A magnet's" : f.kind === "hex" ? "A hex nut's" : "A square nut's"} pocket ${fmtLen(f.width + 2 * f.clearance)} across, ${fmtLen(f.depth)} deep`;
    return `${what}. ${this.where()}`;
  }

  protected ready(): boolean {
    return this.feature.width > 0 && this.feature.depth > 0;
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const sizes = POCKET_SIZES[f.kind];
    const items: PanelItem[] = [
      { type: "choice", label: "For", options: POCKET_KINDS, value: f.kind, lead: true, onChange: (id) => this.setPart(id as PocketFeature["kind"], f.kind === id ? (f.size ?? "") : (lastPocket?.kind === id ? (lastPocket.size ?? "") : sizesDefault(id as PocketFeature["kind"]))) },
      { type: "choice", label: "Size", list: true, options: [...sizes.map((s) => ({ id: s.name, label: s.name })), { id: "", label: "Other" }], value: f.size ?? "", onChange: (id) => this.setPart(f.kind, id) },
      this.num(f.kind === "round" ? "Diameter" : f.kind === "hex" ? "Across flats" : "Side", "width", "length", { min: 0.01, onInput: () => this.changed() }),
      this.num("Depth", "depth", "length", { min: 0.01, onInput: () => this.changed() }),
      this.num("Clearance", "clearance", "length", { min: 0, onInput: () => this.changed() }),
    ];
    if (f.kind !== "round") items.push(this.num("Slot from the side", "slot", "length", { min: 0, onInput: () => this.changed() }), this.num("Screw hole", "hole", "length", { min: 0, onInput: () => this.changed() }));
    if (f.kind !== "round" || (f.slot ?? 0) > 0) items.push(this.num("Turn", "angle", "angle", { onInput: () => this.changed() }));
    return items;
  }

  /** A part chosen: its sizes from the table (the hole for its screw kept on if it was on). */
  private setPart(kind: PocketFeature["kind"], name: string): void {
    const f = this.feature;
    const size = pocketSize(kind, name);
    f.kind = kind;
    if (size) {
      f.size = size.name;
      f.width = size.width;
      f.depth = size.height;
      if ((f.hole ?? 0) > 0 && size.screw) f.hole = size.screw + 2 * f.clearance;
    } else delete f.size;
    if (kind === "round") {
      f.slot = 0;
      f.hole = 0;
    }
    for (const k of ["width", "depth", "hole"]) this.setExpr(k, null);
    this.changed(true);
  }

  private changed(panel = false): void {
    const f = this.feature;
    lastPocket = { kind: f.kind, ...(f.size ? { size: f.size } : {}), width: f.width, depth: f.depth, clearance: f.clearance, angle: f.angle, slot: f.slot, hole: f.hole };
    if (panel) this.render();
    this.update();
    if (!panel) this.setHint();
  }
}

function sizesDefault(kind: PocketFeature["kind"]): string {
  return kind === "round" ? "6×3" : "M3";
}

// ------------------------------------------------------------------ fill recess

/** Fill Recess: a pocket or a hole, told by a face of it, filled up to the flat face it opens in. */
export class FillCavityOp extends FeatureOp<FillCavityFeature> {
  readonly id = "fillCavity";

  constructor(app: AppContext, face: FaceRef | null, existing?: FillCavityFeature) {
    super(app, { ...app.store.newIdentity("fillCavity"), type: "fillCavity", face: face ?? { body: "", center: [0, 0, 0], normal: [0, 0, 1], area: 0 } }, existing);
    const one = facesSlot(app, "Recess", () => (this.feature.face.body ? [this.feature.face] : []), (f) => {
      const last = f.at(-1);
      if (last) this.feature.face = last;
    });
    this.slots = [{ ...one, multi: false, presets: [], describe: () => (this.feature.face.body ? "1 face" : "Tap a face in the recess") }];
    this.finishWhenPicked = true;
  }

  protected hint(): string {
    return this.feature.face.body ? "The recess is filled up to the face it opens in." : "Tap the floor or a wall of a pocket or a hole to fill it.";
  }

  protected items(): PanelItem[] {
    return [];
  }
}

// ------------------------------------------------------------------ lip

const LIPS: { id: LipFeature["kind"]; label: string }[] = [
  { id: "lip", label: "Lip" },
  { id: "groove", label: "Groove" },
];
const SIDES: { id: LipFeature["side"]; label: string }[] = [
  { id: "inside", label: "Inside" },
  { id: "outside", label: "Outside" },
];

/** The lip made last: the groove made next is the one for it (the same side and sizes). */
let lastLip: Pick<LipFeature, "side" | "width" | "height" | "clearance"> | null = null;

export class LipOp extends FeatureOp<LipFeature> {
  readonly id = "lip";

  constructor(app: AppContext, faces: FaceRef[], existing?: LipFeature) {
    // (Half the wall wide, to start with: the wall is about the rim's area over the length round it.)
    const wall = faces[0] ? wallOf(app, faces[0]) : 0;
    const width = wall > 0 ? Math.max(0.4, Math.round(wall * 5) / 10) : 1;
    const start = lastLip ? { ...lastLip, kind: "groove" as const } : { kind: "lip" as const, side: "inside" as const, width, height: Math.max(1, Math.round(width * 3) / 2), clearance: settings.value.printPlay };
    super(app, { ...app.store.newIdentity("lip"), type: "lip", faces, ...start }, existing);
    this.slots = [facesSlot(app, "Rim", () => this.feature.faces, (f) => (this.feature.faces = f))];
    this.active = 0;
  }

  enter(): void {
    // A rim that is gone (it said "pick the face again"): dropped, so the rim tapped now is used. (Kept, the step went
    // on failing on it whatever was picked.)
    const gone = this.existing ? goneRefs(this.app, this.feature.faces, this.feature.id) : [];
    if (gone.length) {
      this.feature.faces = this.feature.faces.filter((f) => !gone.includes(f));
      this.app.ui.toast(`${gone.length} of its rim faces ${gone.length > 1 ? "are" : "is"} gone - tap the rim to put the ${this.feature.kind} on now`);
    }
    super.enter();
  }

  protected hint(): string {
    const f = this.feature;
    if (!f.faces.length) return "Tap the rim: the flat face on top of the wall, round the opening.";
    return f.kind === "lip"
      ? `A lip ${fmtLen(f.width)} wide and ${fmtLen(f.height)} tall along the ${f.side} of the rim. The other half takes the Groove for it.`
      : `The groove for a lip ${fmtLen(f.width)} wide and ${fmtLen(f.height)} tall, ${fmtLen(f.clearance)} of room for it.`;
  }

  protected ready(): boolean {
    return this.feature.faces.length > 0 && this.feature.width > 0 && this.feature.height > 0;
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const items: PanelItem[] = [
      { type: "choice", label: "Make", options: LIPS, value: f.kind, lead: true, onChange: (id) => ((f.kind = id as LipFeature["kind"]), this.changed(true)) },
      { type: "choice", label: "Side", options: SIDES, value: f.side, onChange: (id) => ((f.side = id as LipFeature["side"]), this.changed(true)) },
      this.num("Width", "width", "length", { min: 0.01, onInput: () => this.changed() }),
      this.num("Height", "height", "length", { min: 0.01, onInput: () => this.changed() }),
    ];
    if (f.kind === "groove") items.push(this.num("Clearance", "clearance", "length", { min: 0, onInput: () => this.changed() }));
    return items;
  }

  private changed(panel = false): void {
    const f = this.feature;
    lastLip = { side: f.side, width: f.width, height: f.height, clearance: f.clearance };
    if (panel) this.render();
    this.update();
    if (!panel) this.setHint();
  }

  protected done(): void {
    const f = this.feature;
    if (this.ready()) lastLip = f.kind === "lip" ? { side: f.side, width: f.width, height: f.height, clearance: f.clearance } : null;
    super.done();
  }
}

/** How thick the wall under a rim is, about: the rim's area over half the length of the edges round it (0: not to be told). */
function wallOf(app: AppContext, face: FaceRef): number {
  const body = app.view.body(face.body);
  if (!body) return 0;
  const size = Math.sqrt(face.area) || 1;
  const flat = (p: Vec3) => Math.abs(dot(sub(p, face.center), face.normal)) < 1e-4 * Math.max(1, size);
  let round = 0;
  for (const e of body.edges) if (flat(e.start) && flat(e.mid) && flat(e.end)) round += e.length;
  return round > 0 ? face.area / (round / 2) : 0;
}

// ------------------------------------------------------------------ rib

let lastRib: Pick<RibFeature, "thickness" | "height" | "extend"> | null = null;

export class RibOp extends FeatureOp<RibFeature> {
  readonly id = "rib";

  constructor(app: AppContext, path: PathRef | null, existing?: RibFeature) {
    super(app, { ...app.store.newIdentity("rib"), type: "rib", path: path ?? { kind: "sketch", sketch: "", entities: [] }, ...(lastRib ?? { thickness: 1.6, height: 8, extend: true }) }, existing);
    this.slots = [
      pathSlot(
        app,
        () => (this.picked() ? this.feature.path : null),
        (p) => {
          // (Lines of a sketch: an edge of the body has no plane to stand a rib on.)
          if (p.kind !== "sketch") return void app.ui.toast("A rib is made from lines of a sketch: draw them on the floor, or on a plane above it");
          this.feature.path = p;
        },
      ),
    ];
    this.slots[0].label = "Lines";
    this.active = 0;
  }

  private picked(): boolean {
    const p = this.feature.path;
    return p.kind === "sketch" && p.entities.length > 0;
  }

  protected hint(): string {
    const f = this.feature;
    if (!this.picked()) return "Tap the lines of a sketch the rib follows. Drawn on a face, it rises from it; drawn above the body, it goes down to it.";
    return `A rib ${fmtLen(f.thickness)} thick. Lines on a face rise ${fmtLen(f.height)} from it; lines above the body go down to it.${f.extend ? " Straight ends run on to the walls." : ""}`;
  }

  protected ready(): boolean {
    return this.picked() && this.feature.thickness > 0 && this.feature.height > 0;
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    return [
      this.num("Thickness", "thickness", "length", { min: 0.01, onInput: () => this.changed() }),
      this.num("Height", "height", "length", { min: 0.01, onInput: () => this.changed() }),
      { type: "toggle", label: "Run on to walls", value: f.extend, onChange: (v) => ((f.extend = v), this.changed(true)) },
    ];
  }

  private changed(panel = false): void {
    const f = this.feature;
    lastRib = { thickness: f.thickness, height: f.height, extend: f.extend };
    if (panel) this.render();
    this.update();
    if (!panel) this.setHint();
  }
}
