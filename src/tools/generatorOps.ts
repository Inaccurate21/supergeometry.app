// Parts made from a few numbers (doc GeneratorFeature): a knurled grip, a timing pulley (or two with their belt),
// a hinge printed in one piece - and supports for printing a part (doc SupportsFeature).

import { settings } from "../settings";
import type { GeneratorFeature, PlaneDef, SupportsFeature, TransformFeature, Vec3 } from "../doc/types";
import { pickFile } from "../io/insert";
import { toDisplay } from "../units";
import { parseOffsets } from "../sketch/sketchExtras";
import { beltLength, knurlTeeth, pulleySizes } from "../kernel/generators";
import { CHAINS, chainLinks, chainOf, sprocketSizes } from "../kernel/sprocket";
import { springFault, springPlan } from "../kernel/spring";
import { fittingEnds, fittingFault, type FittingSpec } from "../kernel/fitting";
import { bearingFault, bearingPlan, cycloFault, lanternFault, lanternSizes, binFault, binSizes, fitBar, fitFault, fitHoles, GRID, plateFault, POCKET_H, splineFault, SPLINES } from "../kernel/printGen";
import { CutLayoutTool } from "./production";
import { cabinetBoards, cabinetCutList, cabinetFault, cabinetHardware, cabinetSpec, logCutList, logFault, logFrame, logSpec } from "../kernel/woodGen";
import { CYLINDERS, cylinderPlan, isMini, MINI_CYLINDERS, PROFILES, slotArea, SLOT_SERIES } from "../kernel/catalogGen";
import type { PanelItem } from "../ui/ui";
import { FeatureOp } from "./featureOp";
import { planeSlot } from "./slots";
import type { AppContext } from "./tool";

const FIRST: Record<GeneratorFeature["kind"], Partial<GeneratorFeature>> = {
  knurl: { diameter: 20, length: 15, pitch: 1.2, depth: 0.5, pattern: "diamond", bore: 6 },
  pulley: { teeth: 20, width: 7, flanges: true, hubD: 16, hubL: 6, bore: 5, teeth2: 0, centres: 80, belt: true },
  hinge: { length: 40, leaf: 15, thick: 2.4, knuckles: 5, pin: 3, clearance: 0.4 },
  spring: { spring: "compression", diameter: 12, wire: 1.5, turns: 6, pitch: 4, ends: "ground", leg: 15 },
  fitting: { fitting: "elbow", diameter: 32, diameter2: 25, thick: 2.4, angle: 90, bend: 48, length: 25, sockets: false, depth: 22, clearance: 0.2 },
  sprocket: { chain: "08B", teeth: 17, hubD: 40, hubL: 10, bore: 12, teeth2: 0, centres: 200, belt: true },
  bin: { cellsX: 2, cellsY: 1, units: 3, thick: 1.2, floor: 1, lip: true, magnets: false, divX: 1, divY: 1 },
  baseplate: { cellsX: 3, cellsY: 3, floor: 0, magnets: false },
  cabinet: { width: 600, height: 720, deep: 560, thick: 18, back: 3, plinth: 100, toe: 50, shelves: 1, doors: 2, gap: 2, drawers: 0, slide: 12.5 },
  logFrame: { width: 3000, deep: 2400, diameter: 200, count: 8, length: 250, depth: 0.5 },
  slotProfile: { profile: "2020", length: 500 },
  airCylinder: { bore: 32, stroke: 100, extend: 0, pressure: 6 },
  fitTest: { diameter: 8, count: 6, clearance: 0.05, step: 0.05, thick: 5, length: 12, square: false },
  bearing: { bore: 8, diameter: 30, width: 10, clearance: 0.3, count: 0 },
  cycloDrive: { count: 12, diameter: 60, pin: 6, ecc: 1.5, thick: 6, bore: 16, outCount: 6, outPin: 5, outR: 16, wall: 4, clearance: 0.15 },
  lantern: { count: 8, teeth: 24, pitch: 8, pin: 3, width: 8, thick: 2, bore: 0, clearance: 0.2 },
  crown: { count: 8, teeth: 24, pitch: 8, pin: 3, width: 8, thick: 4, depth: 3, bore: 0, clearance: 0.2 },
  spline: { splineSize: "6×23×26", teeth: 6, minorD: 23, majorD: 26, keyW: 6, clearance: 0.2, length: 40, hubD: 40, hubL: 20 },
};
const last: Partial<Record<GeneratorFeature["kind"], Partial<GeneratorFeature>>> = {};
const NAMES = { knurl: "Knurl", pulley: "Pulley", hinge: "Print-in-place Hinge", sprocket: "Sprocket", spring: "Spring", fitting: "Pipe Fitting", bin: "Grid Bin", baseplate: "Grid Baseplate", fitTest: "Fit Test", bearing: "Printed Bearing", spline: "Spline Shaft", cycloDrive: "Cycloidal Drive", lantern: "Lantern Gear", crown: "Crown Wheel", cabinet: "Cabinet", logFrame: "Log Frame", slotProfile: "Slotted Profile", airCylinder: "Air Cylinder" };

export class GeneratorOp extends FeatureOp<GeneratorFeature> {
  readonly id = "generator";

  constructor(app: AppContext, kind: GeneratorFeature["kind"], plane: PlaneDef | null, existing?: GeneratorFeature) {
    super(
      app,
      {
        ...app.store.newIdentity("generator"),
        type: "generator",
        kind,
        ...FIRST[kind],
        // (The printer's play for parts that move, as set once in Settings.)
        ...(kind === "hinge" ? { clearance: settings.value.printPlayMoving } : {}),
        ...last[kind],
        plane: plane ?? { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] },
      } as GeneratorFeature,
      existing,
    );
    const f = this.feature;
    if (!existing) f.name = NAMES[kind];
    this.slots = [planeSlot(app, "Plane", () => f.plane, (p) => (f.plane = p))];
    this.active = -1;
  }

  protected hint(): string {
    const k = this.feature.kind;
    return k === "knurl"
      ? "A round grip with a knurl, standing on the plane, its middle at the plane's origin. Fuse it with a knob or a handle, or use it alone."
      : k === "pulley"
        ? "A timing pulley for a 2 mm pitch belt (as GT2), its middle at the plane's origin. With a second pulley's teeth: that one along X and the belt round both, and the belt's length to buy."
        : k === "fitting"
          ? "A pipe fitting standing on the plane, its first end at the plane's origin: an elbow (any angle and bend), a tee or a reducer. Butt ends to join end to end, or sockets the pipe slides into with a little play."
        : k === "bin"
          ? "A bin for the 42 mm grid, its middle at the plane's origin: its feet sit in a baseplate's pockets, and with the lip bins stack. Width and depth in cells, height in 7 mm units."
        : k === "baseplate"
          ? "A baseplate for the 42 mm grid, its middle at the plane's origin: a pocket for each cell that bins' feet sit in. Open underneath, or with a floor (for magnets)."
        : k === "cycloDrive"
          ? "A cycloidal drive's disc (one lobe fewer than the pins) and the housing with its ring of pins, flat on the plane. An eccentric in the disc's bore turns it; pins through the output holes take the slow turn off."
        : k === "lantern"
          ? "A lantern pinion (pins between two discs) and the gear that meshes with it, its teeth cut where the pins pass. The gear's middle at the plane's origin, the pinion beside it along X."
        : k === "crown"
          ? "A crown wheel (pegs standing on a disc) and a lantern pinion lying across it, at right angles: the pins pass between the pegs."
        : k === "bearing"
          ? "A ball bearing printed in one go, already together: two rings and the balls between them, a little clearance all round. Print it flat; turn it by hand to free the balls."
        : k === "spline"
          ? "A spline shaft (straight sides, ISO 14 light series or your own sizes) standing on the plane, and a hub beside it with the hole a little bigger to slide on."
        : k === "logFrame"
          ? "A frame of round logs standing on the plane: the walls along X and Y take turns, each log notched where the logs across it below sit, running past the corners; the cut list below."
        : k === "slotProfile"
          ? "A slotted aluminium profile standing on the plane: a T-slot in the middle of each cell's side and the centre bore for an end screw. Simplified to the series' sizes."
        : k === "airCylinder"
          ? "A pneumatic cylinder standing on the plane (its back at the plane): to ISO 15552 the square tube with the tie-rod holes, to ISO 6432 the round mini one with its threaded nose; the rod pushed out as far as asked. Its forces at the pressure below."
        : k === "cabinet"
          ? "A cabinet of boards standing on the plane, its front middle at the plane's origin: sides, bottom, top, shelves, a back, a plinth and doors, each its own body, and the cut list below."
        : k === "fitTest"
          ? "A fit test to print: a peg and a bar of holes, each a little looser (from the notch). The tightest hole the peg goes into freely is this printer's clearance - set it in Settings, Printing."
        : k === "spring"
          ? "A spring of round wire standing on the plane: compression (ends open, closed or ground flat), extension (a loop each end) or torsion (a leg each end). Its free length and rate are worked out (spring steel)."
          : k === "sprocket"
          ? "A sprocket for roller chain, its middle at the plane's origin. With a second sprocket's teeth: that one along X, the chain round both, and its length in links."
          : "A hinge printed in one go, already together: one leaf holds the pin, the other turns on it. Print it flat as it lies; the clearance is the gap between the parts that move (0.3-0.5 mm on most printers).";
  }

  private keep(): void {
    const f = this.feature;
    const { type: _t, id: _i, name: _n, plane: _p, ...rest } = f as GeneratorFeature & { id: string };
    last[f.kind] = rest;
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const on = () => (this.keep(), this.update());
    const again = () => (this.keep(), this.render(), this.update());
    if (f.kind === "knurl") {
      const teeth = knurlTeeth(f.diameter ?? 20, f.pitch ?? 1);
      return [
        { type: "choice", label: "Knurl pattern", value: f.pattern ?? "diamond", options: [{ id: "diamond", label: "Diamond" }, { id: "straight", label: "Straight" }], onChange: (v) => ((f.pattern = v as GeneratorFeature["pattern"]), again()) },
        this.num("Diameter", "diameter", "length", { min: 1, onInput: on }),
        this.num("Length", "length", "length", { min: 0.5, onInput: on }),
        this.num("Pitch", "pitch", "length", { min: 0.3, onInput: on }),
        this.num("Depth", "depth", "length", { min: 0.05, onInput: on }),
        this.num("Bore (0: none)", "bore", "length", { min: 0, onInput: on }),
        { type: "chips", label: "Sizes", chips: [], empty: `${teeth} teeth round it` },
      ];
    }
    if (f.kind === "pulley") {
      const d1 = pulleySizes(f.teeth ?? 20);
      const t2 = f.teeth2 ?? 0;
      const belt = t2 >= 10 ? beltLength(d1.pitchD, pulleySizes(t2).pitchD, f.centres ?? 80) : 0;
      return [
        this.num("Teeth", "teeth", "int", { min: 10, onInput: on }),
        this.num("Belt width + play", "width", "length", { min: 1, onInput: on }),
        { type: "toggle", label: "Flanges", value: f.flanges ?? true, onChange: (v) => ((f.flanges = v), again()) },
        this.num("Hub Ø", "hubD", "length", { min: 0, onInput: on }),
        this.num("Hub length (0: none)", "hubL", "length", { min: 0, onInput: on }),
        this.num("Bore (0: none)", "bore", "length", { min: 0, onInput: on }),
        this.num("Second pulley: teeth (0: none)", "teeth2", "int", { min: 0, onInput: (v) => ((f.teeth2 = v >= 10 ? v : 0), on()) }),
        ...(t2 >= 10 ? [this.num("Between their centres", "centres", "length", { min: 1, onInput: on }), { type: "toggle", label: "The belt too", value: f.belt ?? true, onChange: (v: boolean) => ((f.belt = v), again()) } as PanelItem] : []),
        { type: "chips", label: "Sizes", chips: [], empty: `Pitch Ø ${+d1.pitchD.toFixed(2)}, outside Ø ${+d1.outsideD.toFixed(2)}${belt ? `, belt ${+belt.toFixed(1)} mm (${Math.round(belt / 2)} teeth)` : ""}` },
      ];
    }
    if (f.kind === "spring") {
      const sk = f.spring ?? "compression";
      const spec = { kind: sk, D: f.diameter ?? 12, d: f.wire ?? 1.5, turns: f.turns ?? 6, pitch: f.pitch ?? 4, ends: f.ends ?? "ground", leg: f.leg ?? 15 };
      const bad = springFault(spec);
      const plan = bad ? null : springPlan(spec);
      return [
        { type: "choice", label: "Kind", value: sk, options: [{ id: "compression", label: "Compression", demo: "spring" }, { id: "extension", label: "Extension (loops)", demo: "spring" }, { id: "torsion", label: "Torsion (legs)", demo: "spring" }], onChange: (v) => ((f.spring = v as GeneratorFeature["spring"]), again()) },
        this.num("Coil Ø (to the wire's middle)", "diameter", "length", { min: 0.5, onInput: on }),
        this.num("Wire Ø", "wire", "length", { min: 0.1, onInput: on }),
        this.num(sk === "torsion" ? "Turns (a part turn sets the legs' angle)" : "Active turns", "turns", "number", { min: 0.5, onInput: on }),
        ...(sk === "compression"
          ? [
              this.num("Pitch (one turn's rise)", "pitch", "length", { min: 0.1, onInput: on }),
              { type: "choice", label: "Ends", value: f.ends ?? "ground", options: [{ id: "open", label: "Open ends" }, { id: "closed", label: "Closed ends" }, { id: "ground", label: "Closed and ground" }], onChange: (v: string) => ((f.ends = v as GeneratorFeature["ends"]), again()) } as PanelItem,
            ]
          : []),
        ...(sk === "torsion" ? [this.num("Leg length", "leg", "length", { min: 0.5, onInput: on })] : []),
        { type: "chips", label: "Sizes", chips: [], empty: bad ?? (sk === "torsion" ? `${plan!.rate.toFixed(2)} N·mm per degree` : `Free length ${+plan!.free.toFixed(2)} mm, ${plan!.rate.toFixed(3)} N/mm`) },
      ];
    }
    if (f.kind === "fitting") {
      const fk = f.fitting ?? "elbow";
      const spec: FittingSpec = { kind: fk, D: f.diameter ?? 32, D2: f.diameter2 ?? 25, wall: f.thick ?? 2.4, angle: f.angle ?? 90, bend: f.bend ?? 48, length: f.length ?? 25, sockets: f.sockets ?? false, depth: f.depth ?? 22, play: f.clearance ?? 0.2 };
      const bad = fittingFault(spec);
      const ce = bad ? [] : fittingEnds(spec).centreToEnd;
      return [
        { type: "choice", label: "Kind", value: fk, options: [{ id: "elbow", label: "Elbow", demo: "fitting" }, { id: "tee", label: "Tee", demo: "fitting" }, { id: "reducer", label: "Reducer", demo: "fitting" }], onChange: (v) => ((f.fitting = v as GeneratorFeature["fitting"]), again()) },
        this.num(fk === "reducer" ? "Big end: pipe's outside Ø" : "Pipe's outside Ø", "diameter", "length", { min: 1, onInput: on }),
        ...(fk === "elbow" ? [] : [this.num(fk === "tee" ? "Branch: pipe's outside Ø" : "Small end: pipe's outside Ø", "diameter2", "length", { min: 0.5, onInput: on })]),
        this.num("Wall", "thick", "length", { min: 0.1, onInput: on }),
        ...(fk === "elbow"
          ? [this.num("Angle", "angle", "angle", { min: 1, onInput: on }), this.num("Bend radius (to the axis)", "bend", "length", { min: 0.5, onInput: on }), this.num("Straight past the bend", "length", "length", { min: 0, onInput: on })]
          : [this.num(fk === "tee" ? "Centre to each end" : "Cone's length", "length", "length", { min: 0, onInput: on })]),
        { type: "toggle", label: "Sockets (the pipe slides in)", value: f.sockets ?? false, onChange: (v: boolean) => ((f.sockets = v), again()) },
        ...(f.sockets ? [this.num("Socket depth", "depth", "length", { min: 0.5, onInput: on }), this.num("Play round the pipe", "clearance", "length", { min: 0, onInput: on })] : []),
        { type: "chips", label: "Sizes", chips: [], empty: bad ?? `Centre to end ${[...new Set(ce.map((v) => +v.toFixed(2)))].join(" / ")} mm` },
      ];
    }
    if (f.kind === "bin") {
      const spec = { nx: f.cellsX ?? 1, ny: f.cellsY ?? 1, units: f.units ?? 3, wall: f.thick ?? 1.2, floor: f.floor ?? 1, lip: f.lip ?? true, magnets: f.magnets ?? false, divX: f.divX ?? 1, divY: f.divY ?? 1 };
      const bad = binFault(spec);
      const z = binSizes(spec);
      return [
        this.num("Cells along X", "cellsX", "int", { min: 1, onInput: on }),
        this.num("Cells along Y", "cellsY", "int", { min: 1, onInput: on }),
        this.num("Height (7 mm units)", "units", "int", { min: 1, onInput: on }),
        this.num("Wall", "thick", "length", { min: 0.4, onInput: on }),
        this.num("Floor", "floor", "length", { min: 0.4, onInput: on }),
        this.num("Compartments along X", "divX", "int", { min: 1, onInput: on }),
        this.num("Compartments along Y", "divY", "int", { min: 1, onInput: on }),
        { type: "toggle", label: "Stacking lip", value: f.lip ?? true, onChange: (v) => ((f.lip = v), again()) },
        { type: "toggle", label: "Magnets under the feet", value: f.magnets ?? false, onChange: (v) => ((f.magnets = v), again()) },
        { type: "chips", label: "Sizes", chips: [], empty: bad ?? `${+z.w.toFixed(2)} × ${+z.h.toFixed(2)} × ${+z.height.toFixed(2)} mm` },
      ];
    }
    if (f.kind === "baseplate") {
      const spec = { nx: f.cellsX ?? 3, ny: f.cellsY ?? 3, floor: f.floor ?? 0, magnets: f.magnets ?? false };
      const bad = plateFault(spec);
      return [
        this.num("Cells along X", "cellsX", "int", { min: 1, onInput: on }),
        this.num("Cells along Y", "cellsY", "int", { min: 1, onInput: on }),
        this.num("Floor (0: open)", "floor", "length", { min: 0, onInput: on }),
        { type: "toggle", label: "Magnets in the floor", value: f.magnets ?? false, onChange: (v) => ((f.magnets = v), again()) },
        { type: "chips", label: "Sizes", chips: [], empty: bad ?? `${GRID * spec.nx} × ${GRID * spec.ny} × ${+(spec.floor + POCKET_H).toFixed(2)} mm` },
      ];
    }
    if (f.kind === "cycloDrive") {
      const spec = { N: f.count ?? 12, R: (f.diameter ?? 60) / 2, rp: (f.pin ?? 6) / 2, e: f.ecc ?? 1.5, thick: f.thick ?? 6, bore: f.bore ?? 16, holes: f.outCount ?? 6, outPin: f.outPin ?? 5, outR: f.outR ?? 16, wall: f.wall ?? 4 };
      const bad = cycloFault(spec);
      return [
        this.num("Ring pins", "count", "int", { min: 4, onInput: on }),
        this.num("Pin circle Ø", "diameter", "length", { min: 2, onInput: on }),
        this.num("Pin Ø", "pin", "length", { min: 0.2, onInput: on }),
        this.num("Eccentricity", "ecc", "length", { min: 0.05, onInput: on }),
        this.num("Thickness", "thick", "length", { min: 0.4, onInput: on }),
        this.num("Bore (0: none)", "bore", "length", { min: 0, onInput: on }),
        this.num("Output holes (0: none)", "outCount", "int", { min: 0, onInput: on }),
        ...(spec.holes > 0 ? [this.num("Output pin Ø", "outPin", "length", { min: 0.2, onInput: on }), this.num("Output pins' circle radius", "outR", "length", { min: 0.5, onInput: on })] : []),
        this.num("Housing wall", "wall", "length", { min: 0.4, onInput: on }),
        this.num("Clearance", "clearance", "length", { min: 0, onInput: on }),
        { type: "chips", label: "Sizes", chips: [], empty: bad ?? `${spec.N - 1}:1` },
      ];
    }
    if (f.kind === "lantern" || f.kind === "crown") {
      const spec = { n: f.count ?? 8, z: f.teeth ?? 24, p: f.pitch ?? 8, dp: f.pin ?? 3, c: f.clearance ?? 0.2 };
      const bad = lanternFault(spec);
      const sz = lanternSizes(spec);
      return [
        this.num(f.kind === "crown" ? "Pegs" : "Teeth", "teeth", "int", { min: 8, onInput: on }),
        this.num("Pinion's pins", "count", "int", { min: 5, onInput: on }),
        this.num("Pitch (along the pitch circle)", "pitch", "length", { min: 0.5, onInput: on }),
        this.num("Pin Ø", "pin", "length", { min: 0.2, onInput: on }),
        this.num("Pinion width (between its discs)", "width", "length", { min: 0.5, onInput: on }),
        ...(f.kind === "crown" ? [this.num("Peg height", "depth", "length", { min: 0.2, onInput: on }), this.num("Disc thickness", "thick", "length", { min: 0.4, onInput: on })] : [this.num("Disc thickness", "thick", "length", { min: 1.2, onInput: on })]),
        this.num("Bore (0: none)", "bore", "length", { min: 0, onInput: on }),
        this.num("Clearance", "clearance", "length", { min: 0, onInput: on }),
        { type: "chips", label: "Sizes", chips: [], empty: bad ?? `${spec.z}:${spec.n}, pitch Ø ${+(2 * sz.Rg).toFixed(2)} / ${+(2 * sz.Rp).toFixed(2)}` },
      ];
    }
    if (f.kind === "bearing") {
      const spec = { d: f.bore ?? 8, D: f.diameter ?? 30, B: f.width ?? 10, c: f.clearance ?? 0.3, balls: f.count ?? 0 };
      const bad = bearingFault(spec);
      const pl = bearingPlan(spec);
      return [
        this.num("Bore", "bore", "length", { min: 0.5, onInput: on }),
        this.num("Outside Ø", "diameter", "length", { min: 2, onInput: on }),
        this.num("Width", "width", "length", { min: 1, onInput: on }),
        this.num("Clearance", "clearance", "length", { min: 0.05, onInput: on }),
        this.num("Balls (0: as many as fit)", "count", "int", { min: 0, onInput: on }),
        { type: "chips", label: "Sizes", chips: [], empty: bad ?? `${pl.n} balls Ø ${+pl.db.toFixed(2)}` },
      ];
    }
    if (f.kind === "spline") {
      const std = SPLINES.find((x) => x.id === f.splineSize);
      const spec = { n: std?.n ?? f.teeth ?? 6, d: std?.d ?? f.minorD ?? 23, D: std?.D ?? f.majorD ?? 26, b: std?.b ?? f.keyW ?? 6, c: f.clearance ?? 0.2, length: f.length ?? 40, hubD: f.hubD ?? 0, hubL: f.hubL ?? 0 };
      const bad = splineFault(spec);
      return [
        {
          type: "choice",
          label: "Size",
          list: true,
          value: std ? std.id : "own",
          options: [...SPLINES.map((x) => ({ id: x.id, label: `${x.id} (${x.b})` })), { id: "own", label: "Other" }],
          onChange: (v) => {
            const z = SPLINES.find((x) => x.id === v);
            if (z) Object.assign(f, { splineSize: z.id, teeth: z.n, minorD: z.d, majorD: z.D, keyW: z.b });
            else f.splineSize = undefined;
            again();
          },
        },
        ...(std
          ? []
          : [this.num("Teeth", "teeth", "int", { min: 3, onInput: on }), this.num("Minor Ø", "minorD", "length", { min: 0.5, onInput: on }), this.num("Major Ø", "majorD", "length", { min: 0.6, onInput: on }), this.num("Tooth width", "keyW", "length", { min: 0.2, onInput: on })]),
        this.num("Shaft length", "length", "length", { min: 0.5, onInput: on }),
        this.num("Hub Ø", "hubD", "length", { min: 0, onInput: on }),
        this.num("Hub length (0: none)", "hubL", "length", { min: 0, onInput: on }),
        this.num("Clearance", "clearance", "length", { min: 0, onInput: on }),
        { type: "chips", label: "Sizes", chips: [], empty: bad ?? `${spec.n} × ${spec.d} × ${spec.D}, ${spec.b}` },
      ];
    }
    if (f.kind === "cabinet") {
      const spec = cabinetSpec(f);
      const bad = cabinetFault(spec);
      const boards = bad ? [] : cabinetBoards(spec);
      const list = cabinetCutList(boards);
      const hw = bad ? { hinges: 0, slides: 0, slideLength: 0 } : cabinetHardware(spec, boards);
      return [
        this.num("Width", "width", "length", { min: 1, onInput: on }),
        this.num("Height", "height", "length", { min: 1, onInput: on }),
        this.num("Depth", "deep", "length", { min: 1, onInput: on }),
        this.num("Board thickness", "thick", "length", { min: 1, onInput: on }),
        this.num("Back (0: none)", "back", "length", { min: 0, onInput: on }),
        this.num("Plinth (0: none)", "plinth", "length", { min: 0, onInput: on }),
        this.num("Plinth set back", "toe", "length", { min: 0, onInput: on }),
        this.num("Shelves", "shelves", "int", { min: 0, onInput: on }),
        this.num("Partitions (upright, the shelves in every bay)", "partitions", "int", { min: 0, onInput: () => ((f.partitions ?? 0) > 0 && (f.drawers = 0), again()) }),
        { type: "choice", label: "Doors", value: String(f.doors ?? 2), options: [{ id: "0", label: "None" }, { id: "1", label: "One" }, { id: "2", label: "Two" }], onChange: (v) => ((f.doors = Number(v)), again()) },
        ...((f.doors ?? 2) > 0 ? [{ type: "toggle" as const, label: "Cup hinges (Ø35 cups and the plates' holes bored)", value: !!f.hinges, onChange: (v: boolean) => ((f.hinges = v || undefined), again()) }] : []),
        this.num("Drawers (instead of doors and shelves)", "drawers", "int", { min: 0, onInput: () => ((f.drawers ?? 0) > 0 && ((f.doors = 0), (f.shelves = 0), (f.partitions = 0)), again()) }),
        ...((f.drawers ?? 0) > 0 ? [this.num("Slide each side", "slide", "length", { min: 0, onInput: on })] : []),
        ...(f.doors || (f.drawers ?? 0) > 0 ? [this.num(f.doors ? "Gap round the doors" : "Gap round the fronts", "gap", "length", { min: 0, onInput: on })] : []),
        { type: "chips", label: "Cut list", chips: [], empty: bad ?? list.map((c) => `${c.count} × ${c.size.join(" × ")}`).join(" · ") },
        ...(hw.hinges || hw.slides ? [{ type: "chips" as const, label: "Hardware", chips: [], empty: [hw.hinges ? `${hw.hinges} cup hinges Ø35` : "", hw.slides ? `${hw.slides} pairs of drawer slides ${hw.slideLength} mm` : ""].filter(Boolean).join("; ") }] : []),
        ...(bad
          ? []
          : [
              {
                type: "button" as const,
                label: "Done, lay the boards out on sheets",
                icon: "sheet" as const,
                onClick: () => {
                  // The boards as they come once built: the step's id, then `${id}:2`…; on full boards (2800 × 2070).
                  const id = f.id;
                  const ids = boards.map((_, i) => (i ? `${id}:${i + 1}` : id));
                  this.done();
                  this.app.setTool(new CutLayoutTool(this.app, { bodies: ids, sheet: { w: 2800, h: 2070 } }));
                },
              },
            ]),
      ];
    }
    if (f.kind === "logFrame") {
      const spec = logSpec(f);
      const bad = logFault(spec);
      const list = bad ? [] : logCutList(logFrame(spec));
      return [
        this.num("Width (between the walls' middles)", "width", "length", { min: 1, onInput: on }),
        this.num("Depth (between the walls' middles)", "deep", "length", { min: 1, onInput: on }),
        this.num("Log diameter", "diameter", "length", { min: 1, onInput: on }),
        this.num("Courses", "count", "int", { min: 1, onInput: on }),
        this.num("Past the corner", "length", "length", { min: 0, onInput: on }),
        this.num("Notch (a part of the diameter)", "depth", "number", { min: 0.05, onInput: on }),
        { type: "chips", label: "Cut list", chips: [], empty: bad ?? list.map((c) => `${c.count} × Ø${c.diameter} × ${c.length}`).join(" · ") },
      ];
    }
    if (f.kind === "slotProfile") {
      const name = f.profile ?? "2020";
      return [
        { type: "choice", label: "Profile", value: name, options: PROFILES.map((p) => ({ id: p, label: p })), onChange: (v) => ((f.profile = v), again()) },
        this.num("Length", "length", "length", { min: 1, onInput: on }),
        { type: "chips", label: "Section", chips: [], empty: `${Math.round(slotArea(name))} mm², slot ${SLOT_SERIES[name.slice(0, 2)].open} mm, bore Ø${SLOT_SERIES[name.slice(0, 2)].bore}` },
      ];
    }
    if (f.kind === "airCylinder") {
      const mini = f.series === "6432";
      let note: string;
      try {
        const p = cylinderPlan(Number(f.bore ?? 32), Number(f.stroke ?? 100), Number(f.extend ?? 0), Number(f.pressure ?? 6), mini ? "6432" : "15552");
        note = isMini(p.size)
          ? `Rod Ø${p.size.rod} ${p.size.thread}, tube Ø${p.size.tube}, nose ${p.size.noseThread}, ${p.tube} mm long; ${p.push} N out, ${p.pull} N in`
          : `Rod Ø${p.size.rod} ${p.size.thread}, ${p.size.tube} mm square, ${p.tube} mm long; ${p.push} N out, ${p.pull} N in`;
      } catch (err) {
        note = (err as Error).message;
      }
      return [
        {
          type: "choice",
          label: "Standard",
          value: mini ? "6432" : "15552",
          options: [{ id: "15552", label: "ISO 15552 (square tube)" }, { id: "6432", label: "ISO 6432 (round, mini)" }],
          onChange: (v) => {
            f.series = v === "6432" ? "6432" : undefined;
            // (A bore the other standard has not: its nearest; a stroke past a mini one's: its longest.)
            const list = v === "6432" ? MINI_CYLINDERS : CYLINDERS;
            const b = Number(f.bore ?? 32);
            if (!list.some((c) => c.bore === b)) f.bore = list.reduce((x, c) => (Math.abs(c.bore - b) < Math.abs(x.bore - b) ? c : x)).bore;
            if (v === "6432" && Number(f.stroke ?? 100) > 500) f.stroke = 500;
            again();
          },
        },
        { type: "choice", label: "Bore", value: String(f.bore ?? 32), options: (mini ? MINI_CYLINDERS : CYLINDERS).map((c) => ({ id: String(c.bore), label: `Ø${c.bore}` })), onChange: (v) => ((f.bore = Number(v)), again()) },
        this.num("Stroke", "stroke", "length", { min: 1, onInput: on }),
        this.num("Rod out (0 in, 1 all the way)", "extend", "number", { min: 0, onInput: on }),
        this.num("Pressure (bar)", "pressure", "number", { min: 0.1, onInput: on }),
        { type: "chips", label: "Sizes", chips: [], empty: note },
      ];
    }
    if (f.kind === "fitTest") {
      const spec = { d: f.diameter ?? 8, count: f.count ?? 6, from: f.clearance ?? 0.05, step: f.step ?? 0.05, thick: f.thick ?? 5, peg: f.length ?? 12, square: f.square ?? false };
      const bad = fitFault(spec);
      return [
        { type: "choice", label: "Shape", value: f.square ? "square" : "round", options: [{ id: "round", label: "Round" }, { id: "square", label: "Square" }], onChange: (v) => ((f.square = v === "square" || undefined), again()) },
        this.num(f.square ? "Peg's side" : "Peg's diameter", "diameter", "length", { min: 0.6, onInput: on }),
        this.num("Holes", "count", "int", { min: 2, onInput: on }),
        this.num("First clearance (each side)", "clearance", "length", { min: 0, onInput: on }),
        this.num("Step", "step", "length", { min: 0.005, onInput: on }),
        this.num("Bar thickness", "thick", "length", { min: 0.5, onInput: on }),
        this.num("Peg height", "length", "length", { min: 0.5, onInput: on }),
        { type: "chips", label: "Sizes", chips: [], empty: bad ?? `${fitHoles(spec).map((x) => +x.c.toFixed(3)).join(" / ")} mm; bar ${+fitBar(spec).length.toFixed(1)} mm` },
      ];
    }
    if (f.kind === "sprocket") {
      const ch = chainOf(f.chain);
      const s1 = sprocketSizes(f.teeth ?? 17, ch);
      const t2 = f.teeth2 ?? 0;
      const links = t2 >= 8 ? chainLinks(f.teeth ?? 17, t2, f.centres ?? 200, ch.p).links : 0;
      return [
        { type: "choice", label: "Chain", list: true, value: ch.id, options: CHAINS.map((c) => ({ id: c.id, label: `${c.id} (${c.p} mm)` })), onChange: (v) => ((f.chain = v), again()) },
        this.num("Teeth", "teeth", "int", { min: 8, onInput: on }),
        this.num("Hub Ø", "hubD", "length", { min: 0, onInput: on }),
        this.num("Hub length (0: none)", "hubL", "length", { min: 0, onInput: on }),
        this.num("Bore (0: none)", "bore", "length", { min: 0, onInput: on }),
        this.num("Second sprocket: teeth (0: none)", "teeth2", "int", { min: 0, onInput: (v) => ((f.teeth2 = v >= 8 ? v : 0), on()) }),
        ...(t2 >= 8 ? [this.num("Between their centres", "centres", "length", { min: 1, onInput: on }), { type: "toggle", label: "The chain too", value: f.belt ?? true, onChange: (v: boolean) => ((f.belt = v), again()) } as PanelItem] : []),
        { type: "chips", label: "Sizes", chips: [], empty: `Pitch Ø ${+s1.pitchD.toFixed(2)}, outside Ø ${+s1.outsideD.toFixed(2)}${links ? `, chain ${links} links` : ""}` },
      ];
    }
    return [
      this.num("Length", "length", "length", { min: 4, onInput: on }),
      this.num("Leaf width", "leaf", "length", { min: 2, onInput: on }),
      this.num("Thickness", "thick", "length", { min: 0.6, onInput: on }),
      this.num("Knuckles (odd)", "knuckles", "int", { min: 3, onInput: on }),
      this.num("Pin Ø", "pin", "length", { min: 0.8, onInput: on }),
      this.num("Clearance", "clearance", "length", { min: 0.1, onInput: on }),
    ];
  }

  protected ready(): boolean {
    return true;
  }
}

let lastSup = { angle: 45, spacing: 4, column: 1.6, tip: 0.6 };

/** Print Supports: columns under what overhangs, a body of their own (doc SupportsFeature). */
export class SupportsOp extends FeatureOp<SupportsFeature> {
  readonly id = "supports";

  constructor(app: AppContext, body: string, existing?: SupportsFeature) {
    super(app, { ...app.store.newIdentity("supports"), type: "supports", body, ...lastSup } as SupportsFeature, existing);
    const f = this.feature;
    this.slots = [
      {
        label: "Part",
        describe: () => (f.body ? (app.view.body(f.body)?.name ?? "Body") : "Tap the part"),
        filled: () => !!f.body,
        pick: { profiles: false, planes: false, axes: false },
        shows: () => (f.body ? [{ kind: "body", body: f.body }] : []),
        accept: (hit) => (hit.kind === "face" || hit.kind === "edge" ? ((f.body = hit.body), true) : false),
      },
    ];
    this.active = f.body ? -1 : 0;
  }

  protected hint(): string {
    return "Columns under every face that overhangs more than the angle, down to the bed (the part's lowest point) or to the part below - a body of their own, printed with the part and broken off after. Turn the part the way it prints first (Print Orientation).";
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const on = () => ((lastSup = { angle: f.angle, spacing: f.spacing, column: f.column, tip: f.tip }), this.update());
    return [
      this.num("Overhang from", "angle", "angle", { min: 1, onInput: on }),
      this.num("Apart", "spacing", "length", { min: 0.6, onInput: on }),
      this.num("Column Ø", "column", "length", { min: 0.2, onInput: on }),
      this.num("Tip Ø", "tip", "length", { min: 0.1, onInput: on }),
    ];
  }

  protected ready(): boolean {
    return !!this.feature.body;
  }
}

/**
 * Pattern from a List: a copy of the picked bodies moved by each X, Y, Z of a list (a CSV - from a file or the
 * clipboard), from where they are: holes drilled where a drawing says, parts laid out as a spreadsheet has them.
 */
export class ListPatternOp extends FeatureOp<TransformFeature> {
  readonly id = "listPattern";

  constructor(app: AppContext, bodies: string[], existing?: TransformFeature) {
    super(app, { ...app.store.newIdentity("transform", "Pattern from a List"), type: "transform", bodies, copy: true, op: { kind: "points", offsets: [] } } as TransformFeature, existing);
    const f = this.feature;
    this.slots = [
      {
        label: "Bodies",
        describe: () => (f.bodies.length ? f.bodies.map((b) => app.view.body(b)?.name ?? "Body").join(", ") : "Tap the bodies"),
        filled: () => f.bodies.length > 0,
        pick: { profiles: false, planes: false, axes: false },
        shows: () => f.bodies.map((body) => ({ kind: "body" as const, body })),
        accept: (hit) => {
          if (hit.kind !== "face" && hit.kind !== "edge") return false;
          f.bodies = f.bodies.includes(hit.body) ? f.bodies.filter((b) => b !== hit.body) : [...f.bodies, hit.body];
          return true;
        },
      },
    ];
    this.active = f.bodies.length ? -1 : 0;
  }

  protected hint(): string {
    return "A copy for each line of a list: X, Y and Z (Z may be left out) - how far from where the bodies are now. A CSV from a file or the clipboard, split by commas, semicolons or tabs; a heading line is skipped.";
  }

  private async load(fromClip: boolean): Promise<void> {
    let text = "";
    try {
      if (fromClip) text = await navigator.clipboard.readText();
      else {
        const file = await pickFile(".csv,.txt,.tsv,text/csv,text/plain");
        if (!file) return;
        text = await file.text();
      }
    } catch {
      return this.app.ui.toast("The clipboard can't be read here: save the list as a file and pick it", "error");
    }
    const k = 1 / toDisplay(1);
    const offsets = parseOffsets(text).map((p) => p.map((v) => v * k) as Vec3);
    if (!offsets.length) return this.app.ui.toast("No points in that (X, Y, Z a line)", "error");
    const op = this.feature.op;
    if (op.kind === "points") op.offsets = offsets;
    this.update();
    this.render();
    this.app.ui.toast(`${offsets.length} copies from the list`);
  }

  protected items(): PanelItem[] {
    const op = this.feature.op;
    const n = op.kind === "points" ? op.offsets.length : 0;
    return [
      { type: "chips", label: "Copies", chips: [], empty: n ? `${n} from the list` : "No list yet" },
      { type: "button", label: "List from a file…", icon: "file", primary: !n, onClick: () => void this.load(false) },
      { type: "button", label: "List from the clipboard", icon: "paste", onClick: () => void this.load(true) },
    ];
  }

  protected ready(): boolean {
    const op = this.feature.op;
    return this.feature.bodies.length > 0 && op.kind === "points" && op.offsets.length > 0;
  }
}
