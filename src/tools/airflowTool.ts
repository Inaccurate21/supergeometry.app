// Airflow, two ways. Round the bodies (a wind tunnel): which way the air blows and at what angle, how fast, how fine
// the grid (and finer still round the bodies), thick steady air or real air with the eddy model - the pressure on the
// bodies in colour, lines the air follows, the drag and the forces across it. Through a part: tap the faces of its
// openings as inlets, outlets or open to the room, let the air in at a speed or a flow, or put a fan on an opening -
// the speed through each opening, the flow, the pressure drop, where the air goes fastest, the fan's working point.
// Either way smoke can be let go to drift with the air. The flow is worked out in a worker (analysis/airflowWorker.ts).

import { BufferAttribute, BufferGeometry, DoubleSide, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, Points, PointsMaterial, Vector3 } from "three";
import { airAt, cpNear, newtons, speedAt, toGrid, toWorld, type FlowDir, type Grid, type Vec3 } from "../analysis/airflow";
import type { AirflowDone, AirflowJob, DuctDone, DuctJob, FlowField } from "../analysis/airflowWorker";
import { fanOnFace, type Opening } from "../analysis/duct";
import { holeUnder } from "../analysis/holes";
import { heat } from "../analysis/fea";
import type { BodyMesh } from "../kernel/protocol";
import type { ToolPointer } from "../view/input";
import type { AppContext, Sel, Tool } from "./tool";
import { faceTris } from "./feaTool";
import { settings, type Settings } from "../settings";
import { tr } from "../i18n";
import { resultCard } from "../ui/resultCard";
import { explain, guideCard, workCard, workPart, type Word } from "../ui/workCard";
import type { RoomPart, RoomResult } from "../analysis/ductRoom";

const DIRS: { id: FlowDir; label: string }[] = [
  { id: "+x", label: "Along +X" },
  { id: "-x", label: "Along −X" },
  { id: "+y", label: "Along +Y" },
  { id: "-y", label: "Along −Y" },
  { id: "+z", label: "Along +Z (upwards)" },
  { id: "-z", label: "Along −Z (downwards)" },
];

const GRIDS = [
  { id: "24", label: "Coarse (quick)" },
  { id: "36", label: "Normal" },
  { id: "52", label: "Fine (slower)" },
];
const DUCT_GRIDS = [
  { id: "32", label: "Coarse (quick)" },
  { id: "48", label: "Normal" },
  { id: "64", label: "Fine (slower)" },
];

/** How much further behind the bodies (body lengths). */
const BEHIND = [
  { id: "0", label: "As far as the forces need" },
  { id: "4", label: "Longer (+4 body lengths)" },
  { id: "8", label: "Long (+8 body lengths)" },
];
/** How far past the outlets (× the part's longest side). */
const ROOM = [
  { id: "0", label: "Not at all (quickest)" },
  { id: "1", label: "Near (as long as the part)" },
  { id: "2", label: "Far (2 × the part)" },
  { id: "4", label: "Very far (4 × the part)" },
  { id: "8", label: "Furthest (8 × the part, slow)" },
];
const LONGER = [
  { id: "1", label: "Usual" },
  { id: "2", label: "Twice as long (steadier forces)" },
];
const LINES = [
  { id: "few", label: "Few" },
  { id: "some", label: "Usual" },
  { id: "many", label: "Many" },
];
const LINE_COUNT: Record<string, { tunnel: number; duct: number }> = { few: { tunnel: 5, duct: 25 }, some: { tunnel: 9, duct: 60 }, many: { tunnel: 15, duct: 160 } };
/** What it is worked out on. */
const ENGINES: { id: Settings["airEngine"]; label: string }[] = [
  { id: "auto", label: "The quickest there is (by itself)" },
  { id: "gpu", label: "Graphics card" },
  { id: "cores", label: "Processor, several cores" },
  { id: "one", label: "Processor, one core (keeps a phone cool)" },
];
const SLICES = [
  { id: "", label: "None" },
  { id: "z", label: "Level (across Z)" },
  { id: "y", label: "Upright, along X (across Y)" },
  { id: "x", label: "Upright, along Y (across X)" },
];

/** What is drawn red: the fastest air past the outlets (its slowing shows), or the fastest anywhere. */
const RED = [
  { id: "past", label: "Fastest past the outlet" },
  { id: "all", label: "Fastest anywhere" },
];

/** How it was set last time (kept while the app runs). */
const kept = { behind: "4", room: "2", longer: "1", lines: "some", temp: 20, smokeSpeed: 1, smokeMuch: 1, red: "past" };

const WORDS: Word[] = [
  { name: "Round the bodies", art: "lines", text: "A wind tunnel: the part stands in the air that blows past it. For what the wind does to it: how hard it pushes, where it pulls." },
  { name: "Through the part", art: "inlet", text: "The air goes through the part: a duct, a housing, a nozzle, a fan shroud." },
  { name: "Inlets", art: "inlet", text: "The openings the air comes in by. Tap into the opening, or the face round it." },
  { name: "Outlets", art: "outlet", text: "The openings the air leaves by, into the room. Every opening of the part has to be picked as something, or the air gets out where it is not looked for." },
  { name: "Open to the room", art: "outlet", text: "An opening the air may go either way through, as it likes: the far end of a duct with a fan in it." },
  { name: "Fan", art: "fan", text: "Drives the air in place of a set speed. By its curve: the two numbers on its label - the most flow (nothing in the way) and the most pressure (way shut). Or by its blades." },
  { name: "Behind the outlets", art: "jet", text: "How far the air is followed once it has left the part: it widens, slows and takes the room's air along. The further, the longer it works." },
  { name: "Pressure drop", art: "safety", text: "How hard the air has to be pushed to get through (pascals: 100 Pa is about 1 cm of water). A weak fan manages 20-50 Pa, a strong one a few hundred." },
  { name: "Drag coefficient", art: "lines", text: "How badly the shape slips through the air, whatever its size: a flat plate about 1.2, a ball about 0.5, a drop 0.05. The drag in newtons is how hard the wind pushes it." },
  { name: "Angle of attack (°)", art: "angle", text: "How far the wind comes at it from below: a wing leaned back by it lifts." },
  { name: "Real air (turbulence model)", art: "lines", text: "Off: thick, calm air, quick and good for comparing shapes. On: air as thin as it really is, with its eddies: closer to the truth, slower." },
  { name: "Grid", art: "mesh", text: "The air is worked out in small cubes. Finer: narrow places come out better, but it takes many times longer." },
  { name: "Worked out on", art: "mesh", text: "The graphics card works out thousands of cubes at once, many times quicker than the processor - on newer phones too. Where the browser does not let it be used, the processor's cores share the work. One core is the slowest, but a phone stays cool and its battery lasts." },
  { name: "Slice", art: "slice", text: "A sheet through the air coloured by its speed, blue still to red fast; its place is dragged with the slider." },
];

type Role = "in" | "out" | "open";
// (A sketch's shape over an opening the part leaves open - a shelled box's open end - stands for it: body "sketch:<id>",
// face its region, and its triangles with the normal turned out of the part. One hole of several in a face: the face,
// which hole, and triangles over it.)
type Pick = { body: string; face: number; role: Role; hole?: number; shape?: { tris: number[]; normal: [number, number, number] } };

/** The world axis a grid axis lies along, as a word (+X, −Z…); none when it lies askew. */
function axisWord(g: Grid, row: number): string | null {
  const r = g.frame[row];
  const k = r.findIndex((v) => Math.abs(v) > 0.999);
  return k < 0 ? null : `${r[k] < 0 ? "−" : "+"}${"XYZ"[k]}`;
}

export class AirflowTool implements Tool {
  readonly id = "airflow";
  private mode: "tunnel" | "duct" = "tunnel";
  private dir: FlowDir = "+x";
  private pitch = 0;
  private yaw = 0;
  private speed = 10;
  private cells = "24";
  private ductCells = "32";
  private finer = false;
  private real = false;
  // Through a part.
  private picks: Pick[] = [];
  private picking: Role | "fan" = "in";
  private letIn: "speed" | "flow" = "speed";
  private flow = 10;
  private fanAt: Pick | null = null;
  private fanQ = 20;
  private fanP = 30;
  private fanD = 0;
  private fanOut = false;
  private fanRpm = 0;
  private fanKind: "curve" | "blades" = "curve";
  /** Real air in the part: chosen, or a fan from its blades (always in real air). */
  private get realUsed(): boolean {
    return this.real || (!!this.fanAt && this.fanKind === "blades");
  }
  private bladeCount = 5;
  private bladePitch = 25;
  private bladeChord = 0;
  private bladeHub = 0;
  private fanBack = false;
  // The work.
  private worker: Worker | null = null;
  private progress: number | null = null;
  private done: AirflowDone | null = null;
  private duct: DuctDone["duct"] | null = null;
  private room: RoomResult | null = null;
  /** A sheet through the air, coloured by its speed: across which axis, and how far along it (0 to 1). */
  private slice = "";
  private sliceAt = 0.5;
  private sheet: Mesh | null = null;
  private showLines = true;
  private showPressure = true;
  private smoke = false;
  /** The lines lit in pulses running along them with the air (faster where it is faster). */
  private flowing = false;
  /** Per line vertex: its colour and how far along its line the air has come to it (cubes over the inlet speed). */
  private lineBase: Float32Array = new Float32Array(0);
  private lineTime: Float32Array = new Float32Array(0);
  private lines: LineSegments | null = null;
  private smokePts: Points | null = null;
  private smokeFrame = 0;

  constructor(
    private app: AppContext,
    private bodies: string[],
  ) {}

  private meshes(): BodyMesh[] {
    return this.app.view.bodyList.filter((b) => this.bodies.includes(b.id));
  }

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Airflow", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.show();
  }

  /** Through a part: a tapped face becomes an opening of the kind being picked (tapped again: dropped), or the fan's. */
  tap(p: ToolPointer): void {
    if (this.mode !== "duct") return;
    const h = this.app.view.pick(p.x, p.y, { edges: false, vertices: false, profiles: true, planes: false, axes: false });
    let hit: { body: string; face: number; hole?: number; shape?: Pick["shape"] } | null = null;
    if (h?.kind === "profile") {
      const t = this.app.view.profileTris(h.sketch, h.region);
      if (t) {
        // Out of the part: towards the eye that looks into the opening.
        const c = this.app.view.cam.camera.position;
        const s = (c.x - h.point[0]) * t.normal[0] + (c.y - h.point[1]) * t.normal[1] + (c.z - h.point[2]) * t.normal[2] < 0 ? -1 : 1;
        hit = { body: `sketch:${h.sketch}`, face: h.region, shape: { tris: t.tris, normal: [t.normal[0] * s, t.normal[1] * s, t.normal[2] * s] } };
      }
    } else {
      // Into an opening - the inside seen through it, or nothing at all: the face round it (its rim may be too thin to tap).
      const ray = this.app.view.rayAt(p.x, p.y);
      const o = ray.origin.toArray();
      const far = h ? Math.hypot(...[0, 1, 2].map((k) => (h as { point: number[] }).point[k] - o[k])) - 1e-3 : Infinity;
      hit = holeUnder(this.meshes(), o, ray.direction.toArray(), far);
      if (!hit && h?.kind === "face" && this.bodies.includes(h.body)) hit = { body: h.body, face: h.face };
    }
    if (!hit) return this.app.ui.toast("Tap an opening or a face of the part, or a sketch's shape drawn over an opening");
    if (this.picking === "fan") {
      const same = this.fanAt && this.fanAt.body === hit.body && this.fanAt.face === hit.face && this.fanAt.hole === hit.hole;
      this.fanAt = same ? null : { body: hit.body, face: hit.face, role: "open", hole: hit.hole, shape: hit.shape };
      if (this.fanAt) {
        const f = this.faceOpening(this.fanAt);
        if (f) this.fanD = Math.round(fanOnFace(f).diameter * 10) / 10;
      }
    } else {
      const i = this.picks.findIndex((q) => q.body === hit!.body && q.face === hit!.face && q.hole === hit!.hole);
      if (i >= 0 && this.picks[i].role === this.picking) this.picks.splice(i, 1);
      else if (i >= 0) this.picks[i].role = this.picking;
      else this.picks.push({ body: hit.body, face: hit.face, role: this.picking, hole: hit.hole, shape: hit.shape });
    }
    this.show();
  }

  /** An opening's face as the solver takes it: its triangles and its normal. */
  private faceOpening(q: Pick): Opening | null {
    if (q.shape) return { tris: q.shape.tris, normal: q.shape.normal, role: q.role };
    const b = this.meshes().find((m) => m.id === q.body);
    if (!b) return null;
    const [t] = faceTris(b, [q.face]);
    if (!t || !t.tris.length) return null;
    return { tris: t.tris, normal: t.normal, role: q.role };
  }

  private lightFaces(): void {
    const sels: Sel[] = this.mode === "duct" ? [...this.picks, ...(this.fanAt ? [this.fanAt] : [])].map((q): Sel => (q.shape && q.hole === undefined ? { kind: "profile", sketch: q.body.slice(7), region: q.face } : { kind: "face", body: q.body, face: q.face })) : [];
    this.app.light(sels);
  }

  private count(role: Role): string {
    const n = this.picks.filter((q) => q.role === role).length;
    return n ? `${n} ${tr(n === 1 ? "face" : "faces")}` : "";
  }

  private show(): void {
    this.lightFaces();
    const busy = this.progress !== null;
    const words = () => explain("Airflow", WORDS);
    const go: import("../ui/ui").PanelItem = { type: "button", label: busy ? "Stop" : this.done || this.duct ? "Blow again" : "Blow", icon: busy ? "close" : "play", primary: true, onClick: () => (busy ? this.stopWork() : this.solve()) };
    const more: import("../ui/ui").PanelItem[] = [
      { type: "choice", label: "Worked out on", list: true, options: ENGINES, value: settings.value.airEngine, onChange: (v) => (settings.set("airEngine", v as Settings["airEngine"]), this.show()) },
      { type: "choice", label: "Lines: how many", list: true, options: LINES, value: kept.lines, onChange: (v) => ((kept.lines = v), this.show()) },
      { type: "number", label: "Air temperature (°C)", value: kept.temp, kind: "number", onInput: (v) => (kept.temp = Math.max(-60, Math.min(300, v))) },
    ];
    const items: import("../ui/ui").PanelItem[] = [
      { type: "choice", label: "Air", options: [{ id: "tunnel", label: "Round the bodies" }, { id: "duct", label: "Through the part" }], value: this.mode, onChange: (v) => this.setMode(v as "tunnel") },
    ];
    if (this.mode === "tunnel") {
      items.push(
        { type: "choice", label: "The air blows", list: true, options: DIRS, value: this.dir, onChange: (v) => ((this.dir = v as FlowDir), this.show()) },
        { type: "number", label: "Angle of attack (°)", value: this.pitch, kind: "number", onInput: (v) => (this.pitch = Math.max(-60, Math.min(60, v))) },
        { type: "number", label: "Turned sideways (°)", value: this.yaw, kind: "number", onInput: (v) => (this.yaw = v) },
        { type: "number", label: "Air speed (m/s)", value: this.speed, kind: "number", min: 0.1, onInput: (v) => ((this.speed = v), this.done && this.show()) },
        { type: "choice", label: "Grid", options: GRIDS, value: this.cells, onChange: (v) => ((this.cells = v), this.show()) },
        { type: "toggle", label: "Finer grid round the bodies (slower)", value: this.finer, onChange: (v) => (this.finer = v) },
        { type: "toggle", label: "Real air (turbulence model)", value: this.real, onChange: (v) => (this.real = v) },
        { type: "choice", label: "Behind the bodies", list: true, options: BEHIND, value: kept.behind, onChange: (v) => ((kept.behind = v), this.show()) },
        { type: "choice", label: "Time worked out", list: true, options: LONGER, value: kept.longer, onChange: (v) => ((kept.longer = v), this.show()) },
        ...more,
        go,
      );
    } else {
      const fanFace = this.fanAt ? tr("1 face") : "";
      items.push(
        { type: "slot", label: "Inlets", value: this.count("in") || "Tap the faces where the air comes in", active: this.picking === "in", filled: this.picks.some((q) => q.role === "in"), onClick: () => ((this.picking = "in"), this.show()) },
        { type: "slot", label: "Outlets", value: this.count("out") || "Tap the faces where the air leaves", active: this.picking === "out", filled: this.picks.some((q) => q.role === "out"), onClick: () => ((this.picking = "out"), this.show()) },
        { type: "slot", label: "Open to the room", value: this.count("open") || "Openings the air may go either way through", active: this.picking === "open", filled: this.picks.some((q) => q.role === "open"), onClick: () => ((this.picking = "open"), this.show()) },
        { type: "slot", label: "Fan", value: fanFace || "Tap the face of the opening it sits in", active: this.picking === "fan", filled: !!this.fanAt, onClick: () => ((this.picking = "fan"), this.show()) },
      );
      if (this.fanAt)
        items.push(
          { type: "choice", label: "The fan given by", options: [{ id: "curve", label: "Its curve (flow, pressure)" }, { id: "blades", label: "Its blades" }], value: this.fanKind, onChange: (v) => ((this.fanKind = v as "curve"), this.show()) },
          ...(this.fanKind === "curve"
            ? ([
                { type: "number", label: "Fan: flow with nothing in the way (m³/h)", value: this.fanQ, kind: "number", min: 0.01, onInput: (v: number) => (this.fanQ = v) },
                { type: "number", label: "Fan: pressure with the way shut (Pa)", value: this.fanP, kind: "number", min: 0.01, onInput: (v: number) => (this.fanP = v) },
              ] as const)
            : ([
                { type: "number", label: "Blades: how many", value: this.bladeCount, kind: "number", min: 1, onInput: (v: number) => (this.bladeCount = Math.max(1, Math.round(v))) },
                { type: "number", label: "Blades: angle at the tip (°, from the turning plane)", value: this.bladePitch, kind: "number", min: 0, onInput: (v: number) => (this.bladePitch = v) },
                { type: "number", label: "Blades: width (mm; 0: a quarter of the radius)", value: this.bladeChord, kind: "number", min: 0, onInput: (v: number) => (this.bladeChord = v) },
                { type: "number", label: "Hub diameter (mm; 0: a third of the fan's)", value: this.bladeHub, kind: "number", min: 0, onInput: (v: number) => (this.bladeHub = v) },
              ] as const)),
          { type: "number", label: "Fan diameter (mm)", value: this.fanD, kind: "number", min: 0.1, onInput: (v) => (this.fanD = v) },
          { type: "toggle", label: "The fan blows out", value: this.fanOut, onChange: (v) => (this.fanOut = v) },
          { type: "number", label: this.fanKind === "blades" ? "Fan: blade speed (rpm)" : "Fan: blade speed (rpm; 0: the air is only pushed, not turned)", value: this.fanRpm, kind: "number", min: 0, onInput: (v) => (this.fanRpm = v) },
          { type: "toggle", label: "The blades turn the other way", value: this.fanBack, onChange: (v) => (this.fanBack = v) },
        );
      else
        items.push(
          { type: "choice", label: "Air let in", options: [{ id: "speed", label: "Speed (m/s)" }, { id: "flow", label: "Flow (m³/h)" }], value: this.letIn, onChange: (v) => ((this.letIn = v as "speed"), this.show()) },
          this.letIn === "speed"
            ? { type: "number", label: "Air speed (m/s)", value: this.speed, kind: "number", min: 0.01, onInput: (v) => (this.speed = v) }
            : { type: "number", label: "Flow (m³/h)", value: this.flow, kind: "number", min: 0.001, onInput: (v) => (this.flow = v) },
        );
      items.push(
        { type: "choice", label: "Grid", options: DUCT_GRIDS, value: this.ductCells, onChange: (v) => ((this.ductCells = v), this.show()) },
        { type: "toggle", label: "Real air (turbulence model)", value: this.real, onChange: (v) => (this.real = v) },
        { type: "choice", label: "Behind the outlets", list: true, options: ROOM, value: kept.room, onChange: (v) => ((kept.room = v), this.show()) },
        ...more,
        go,
      );
    }
    const has = this.mode === "tunnel" ? !!this.done : !!this.duct;
    if (has) {
      items.push(
        { type: "toggle", label: "Pressure on the bodies", value: this.showPressure, onChange: (v) => ((this.showPressure = v), this.draw(), this.show()) },
        { type: "toggle", label: "Lines the air follows", value: this.showLines, onChange: (v) => ((this.showLines = v), this.draw(), this.show()) },
        { type: "toggle", label: "Smoke", value: this.smoke, onChange: (v) => ((this.smoke = v), this.startSmoke(), this.show()) },
        { type: "toggle", label: "Flowing lines", value: this.flowing, onChange: (v) => ((this.flowing = v), this.startSmoke(), this.show()) },
        ...(this.smoke || this.flowing ? [{ type: "slider" as const, label: "Speed shown", value: kept.smokeSpeed, min: 0.1, max: 4, step: 0.1, show: (v: number) => `×${v.toFixed(1)}`, onInput: (v: number) => (kept.smokeSpeed = v) }] : []),
        ...(this.smoke ? [{ type: "slider" as const, label: "Smoke: how much", value: kept.smokeMuch, min: 0.2, max: 4, step: 0.2, show: (v: number) => `×${v.toFixed(1)}`, onInput: (v: number) => ((kept.smokeMuch = v), this.startSmoke()) }] : []),
        ...(this.room ? [{ type: "choice" as const, label: "Red is", list: true, options: RED.map(({ id, label }) => ({ id, label: `${tr(label)} (${+((id === "past" ? this.roomTop * this.duct!.vref : this.duct!.fastest.speed * 0.85)).toPrecision(2)} m/s)` })), value: kept.red, onChange: (v: string) => ((kept.red = v), this.draw(), this.show()) }] : []),
        ...(this.showLines ? [{ type: "button" as const, label: "Fit with the air", icon: "fit" as const, onClick: () => this.fitAir() }] : []),
        { type: "choice", label: "Slice", list: true, options: SLICES, value: this.slice, onChange: (v) => ((this.slice = v), this.drawSlice(), this.show()) },
        ...(this.slice ? [{ type: "slider" as const, label: "Slice: where", value: this.sliceAt, min: 0, max: 1, step: 0.01, show: (v: number) => `${Math.round(v * 100)}%`, onInput: (v: number) => ((this.sliceAt = v), this.drawSlice()) }] : []),
        { type: "button", label: "Clear the result", icon: "trash", onClick: () => ((this.done = null), (this.duct = null), (this.room = null), this.clear(), this.card(null), this.show()) },
      );
    }
    items.push({ type: "button", label: "What the words mean", icon: "hint", onClick: words });
    const said = this.mode === "tunnel" ? this.tunnelLines() : this.ductLines();
    this.card(said && [...said, this.ranLine()]);
    if (!has && this.mode === "duct") this.app.ui.setHint(this.picking === "fan" ? "Tap the face of the opening the fan sits in." : "Tap into the part's openings (or their faces): where the air comes in, where it leaves. An open end with no edge of its own: draw a shape over it in a sketch and tap the shape.");
    else this.app.ui.setHint(null);
    const role = this.picks.some((q) => q.role === "in") || this.fanAt ? "out" : "in";
    guideCard(
      "airflow",
      has || busy
        ? null
        : this.mode === "tunnel"
          ? { name: "Round the bodies", text: "The part stands in the wind. Set which way it blows and how fast, then Blow. To let the air through the part instead: Air, Through the part.", more: words }
          : this.picking === "fan"
            ? { name: "Fan", text: "Tap the face of the opening the fan sits in.", more: words }
            : this.picks.some((q) => q.role !== "in") && role === "out"
              ? null
              : role === "in"
                ? { name: "Inlets", text: "Tap the openings the air comes in by: into the hole, or the face round it. A fan in place of a set speed: Fan.", more: words }
                : { name: "Outlets", text: "Now choose Outlets and tap the openings the air leaves by. Every opening of the part has to be picked.", more: words },
    );
    this.app.ui.showPanel({ title: "Airflow", beta: true, items, onDone: () => this.app.setTool(null) });
  }

  private setMode(m: "tunnel" | "duct"): void {
    if (m === this.mode) return;
    this.mode = m;
    this.worker?.terminate();
    this.worker = null;
    this.progress = null;
    workCard("airflow", null);
    this.done = null;
    this.duct = null;
    this.room = null;
    this.clear();
    this.show();
  }

  private stopWork(): void {
    this.worker?.terminate();
    this.worker = null;
    this.progress = null;
    workCard("airflow", null);
    this.show();
  }

  /** What the result was worked out on, and how long it took (s). */
  private ranOn: { gpu?: string; cores?: number } = {};
  private took = 0;
  private ranLine(): string {
    const { gpu, cores } = this.ranOn;
    return `${tr("Worked out on")}: ${gpu ? `${tr("graphics card")} (${gpu})` : cores === 1 ? tr("one core of the processor") : `${tr("processor cores")}: ${cores ?? 1}`} · ${this.took < 10 ? this.took.toFixed(1) : Math.round(this.took)} s`;
  }

  private tunnelLines(): string[] | null {
    const d = this.done;
    if (!d) return null;
    const r = d.result;
    const areaMm2 = r.area * d.grid.h * d.grid.h;
    const f = (c: number) => newtons(c, this.speed, areaMm2, airAt(this.solvedTemp).rho);
    const n = (v: number) => (Math.abs(v) < 1e-9 ? "0" : Math.abs(v) < 0.01 ? v.toExponential(2) : v.toFixed(3));
    const a1 = axisWord(d.grid, 1), a2 = axisWord(d.grid, 2);
    const across = a1 && a2
      ? `${tr("Across")} ${a1}: C ${r.coeff[1].toFixed(2)} (${n(f(r.coeff[1]))} N) · ${a2}: C ${r.coeff[2].toFixed(2)} (${n(f(r.coeff[2]))} N)`
      : `${tr("Lift")} C ${r.coeff[2].toFixed(2)} (${n(f(r.coeff[2]))} N) · ${tr("side force")} C ${r.coeff[1].toFixed(2)} (${n(f(r.coeff[1]))} N)`;
    return [
      `${tr("Drag coefficient")} Cd ${r.coeff[0].toFixed(2)} · ${tr("drag")} ${n(f(r.coeff[0]))} N ${tr("at a speed of")} ${this.speed} m/s`,
      across,
      `${tr("Frontal area")} ${(areaMm2 / 100).toFixed(1)} cm² · ${tr("grid")} ${d.grid.dims.join("×")} (${d.grid.h.toFixed(2)} mm)${d.finer ? ` · ${tr("finer round the bodies")}` : ""} · Re ≈ ${Math.round(r.re)}${d.reReal ? ` (${tr("real air")} ≈ ${Math.round(d.reReal)})` : ""}`,
      `${tr("Pressure: blue pulls → red pushes")} · ${this.real ? tr("real air with the eddy model and the law of the wall where the air stays on the surface: still an estimate on a coarse grid") : tr("an estimate: a coarse grid and a low Reynolds number - good for comparing shapes")}`,
    ];
  }

  private ductLines(): string[] | null {
    const r = this.duct;
    if (!r) return null;
    const v = (x: number) => (Math.abs(x) < 0.01 ? x.toExponential(2) : x.toFixed(2));
    const word = { in: "Inlet", out: "Outlet", open: "Opening" } as const;
    const lines: string[] = [];
    if (r.fan) lines.push(`${tr("The fan runs at")} ${v(r.fan.flow)} m³/h · ${v(r.fan.pressure)} Pa${r.fan.swirl !== undefined ? ` · ${tr("the air goes round past it at")} ${v(r.fan.swirl)} m/s${this.realUsed ? "" : ` (${tr("thick air slows the swirl down at once and costs flow: switch on real air for spinning blades")})`}` : ""}`);
    else lines.push(`${tr("Pressure drop inlet → outlet")} ${v(r.drop)} Pa`);
    const n: Record<string, number> = {};
    for (const o of r.openings) {
      n[o.role] = (n[o.role] ?? 0) + 1;
      // (Words of their own: a bare "in" is also the unit, the inch, and was shown "do środka" on the units button.)
      const way = o.flow >= 0 ? tr("flowing in") : tr("flowing out");
      lines.push(`${tr(word[o.role])} ${n[o.role]}: ${v(Math.abs(o.speed))} m/s ${way} · ${v(Math.abs(o.flow))} m³/h · ${(o.area / 100).toFixed(2)} cm²`);
    }
    const q = this.room;
    if (q) lines.push(`${tr("Behind the outlet its fastest air goes")}: ${q.reach.map((x) => `${Math.round(x.at)} mm: ${v(x.speed)} m/s`).join(" · ")}${q.half !== undefined ? ` · ${tr("down to half after")} ${Math.round(q.half)} mm` : ""}`);
    if (r.thin) lines.push(tr("walls thinner than a cube: each taken as a cube thick, so the passages are up to a cube narrower - a finer grid is closer"));
    lines.push(`${tr("Fastest")} ${v(r.fastest.speed)} m/s ${tr("at")} (${r.fastest.at.map((x) => x.toFixed(1)).join(", ")}) mm - ${tr("where the air is choked")}`);
    lines.push(`${tr("grid")} ${r.dims.join("×")} (${r.grid.h.toFixed(2)} mm) · Re ≈ ${Math.round(r.re)} (${tr("real air")} ≈ ${Math.round(r.reReal)})${this.realUsed ? ` · ${r.across >= 8 ? tr("real air with the law of the wall: the pressure drop within about 20% (checked on a straight pipe)") : tr("real air: too few cubes across the opening for the law of the wall (8 or more) - make the grid finer")}` : ` · ${tr("thick steady air: the pressure drop is an estimate")}`}`);
    return lines;
  }

  private solve(): void {
    const ms = this.meshes();
    if (!ms.length) return this.app.ui.toast("The bodies are not there", "error");
    if (ms.some((b) => b.openEdges?.length)) return this.app.ui.toast("A body is not closed: each has to be a solid", "error");
    const meshes = ms.map((b) => ({ positions: Float32Array.from(b.positions), indices: Uint32Array.from(b.indices) }));
    let job: AirflowJob | DuctJob;
    if (this.mode === "tunnel") job = { mode: "tunnel", meshes, dir: this.dir, n: Number(this.cells), pitch: this.pitch, yaw: this.yaw, finer: this.finer, real: this.real, speed: this.speed, behind: Number(kept.behind), longer: Number(kept.longer), temp: kept.temp, lines: LINE_COUNT[kept.lines].tunnel };
    else {
      const picks = [...this.picks];
      // The fan's opening is open to the room (unless picked already).
      if (this.fanAt && !picks.some((q) => q.body === this.fanAt!.body && q.face === this.fanAt!.face)) picks.push({ ...this.fanAt });
      const openings = picks.map((q) => this.faceOpening(this.fanAt ? { ...q, role: "open" } : q)).filter((o): o is Opening => !!o);
      if (!openings.length && !this.fanAt) return this.app.ui.toast("Tap the faces of the openings first", "error");
      let fan: DuctJob["fan"];
      if (this.fanAt) {
        const f = this.faceOpening(this.fanAt);
        if (!f) return this.app.ui.toast("Tap the face of the opening the fan sits in", "error");
        const at = fanOnFace(f);
        const s = this.fanOut ? -1 : 1;
        const diameter = this.fanD || at.diameter;
        if (this.fanKind === "blades" && !(this.fanRpm > 0)) return this.app.ui.toast("Set the blades' speed (rpm)", "error");
        const blades = this.fanKind === "blades" ? { count: this.bladeCount, pitch: this.bladePitch, chord: this.bladeChord || diameter / 8, hub: this.bladeHub || diameter / 3 } : undefined;
        fan = { center: at.center, axis: [at.axis[0] * s, at.axis[1] * s, at.axis[2] * s], diameter, ...(blades ? { blades } : { q0: this.fanQ, p0: this.fanP }), ...(this.fanRpm > 0 ? { rpm: this.fanBack ? -this.fanRpm : this.fanRpm } : {}) };
      }
      // (A fan from its blades always in real air: its blades' lift and drag are real air's.)
      job = { mode: "duct", meshes, n: Number(this.ductCells), openings, fan, real: this.real || !!fan?.blades, temp: kept.temp, lines: LINE_COUNT[kept.lines].duct, room: Number(kept.room) * this.longest(), roomCells: { "32": 130000, "48": 260000, "64": 450000 }[this.ductCells], ...(fan ? {} : this.letIn === "speed" ? { speed: this.speed } : { flow: this.flow }) };
    }
    this.worker?.terminate();
    const w = new Worker(new URL("../analysis/airflowWorker.ts", import.meta.url), { type: "module" });
    this.worker = w;
    this.progress = 0;
    this.solvedTemp = kept.temp;
    workCard("airflow", null);
    this.show();
    workCard("airflow", { says: "Working out the flow…", stop: () => this.stopWork() });
    const began = performance.now();
    w.onmessage = (e: MessageEvent<{ progress?: number; on?: { gpu?: string; cores?: number }; done?: AirflowDone | DuctDone; error?: string }>) => {
      if (this.worker !== w) return;
      if (e.data.on) return void (this.ranOn = e.data.on);
      if (e.data.progress !== undefined) {
        // (In the card over the line only: the window drawn again would shut the list being picked from.)
        this.progress = e.data.progress;
        return workPart("airflow", e.data.progress);
      }
      w.terminate();
      workCard("airflow", null);
      this.worker = null;
      this.progress = null;
      if (e.data.error) this.app.ui.toast(`${tr("Could not work out the flow")}: ${tr(e.data.error)}`, "error");
      const d = e.data.done;
      if (d && "duct" in d) {
        this.duct = d.duct;
        this.room = d.room ?? null;
        const u = d.room?.u;
        this.roomTop = 0.1;
        if (u) for (let i = 0; i < u.length; i += 3) this.roomTop = Math.max(this.roomTop, Math.hypot(u[i], u[i + 1], u[i + 2]));
      }
      else if (d) this.done = d;
      this.took = (performance.now() - began) / 1000;
      if (d) this.draw();
      this.show();
    };
    w.onerror = () => {
      workCard("airflow", null);
      this.worker = null;
      this.progress = null;
      this.app.ui.toast("The airflow stopped (too fine a grid?)", "error");
      this.show();
    };
    const on = settings.value.airEngine;
    const engine = { gpu: on === "auto" || on === "gpu", softGpu: on === "gpu", ...(on === "one" ? { cores: 1 } : {}) };
    w.postMessage({ ...job, engine }, meshes.flatMap((m) => [m.positions.buffer, m.indices.buffer]));
  }

  /** The results in a small window of their own (the hint line shows only warnings). */
  private card(lines: string[] | null): void {
    resultCard("airflow", "Airflow", lines);
  }

  private clear(): void {
    if (this.lines) {
      this.app.view.overlay.remove(this.lines);
      this.lines.geometry.dispose();
      (this.lines.material as LineBasicMaterial).dispose();
      this.lines = null;
    }
    this.clearSlice();
    this.stopSmoke();
    this.app.view.setResultMesh(null);
    this.app.view.setGhost(false);
    this.app.view.requestRender?.();
  }

  /** The air's temperature the result was worked out at. */
  private solvedTemp = 15;

  /** The bodies' longest side (mm). */
  private longest(): number {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const b of this.meshes()) for (let i = 0; i < b.positions.length; i++) ((lo[i % 3] = Math.min(lo[i % 3], b.positions[i])), (hi[i % 3] = Math.max(hi[i % 3], b.positions[i])));
    return Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  }

  /** The flow the lines and the smoke go by: the tunnel's; or the part's, then the room's past its outlets. */
  private fields(): FlowField[] {
    if (this.mode === "tunnel") return this.done ? [this.done.field] : [];
    const r = this.duct;
    return r ? [{ grid: r.grid, dims: r.dims, u: r.u, solid: r.solid }, ...this.rooms()] : [];
  }

  /** The room past the outlets: near them, and further on in bigger cubes. */
  private rooms(): RoomPart[] {
    return this.room ? [this.room, ...(this.room.far ? [this.room.far] : [])] : [];
  }

  /** The air's speed (× the reference) at a world point, along world axes; null in a solid or outside. */
  private speedOf(fs: FlowField[], p: Vec3): Vec3 | null {
    for (const f of fs) {
      const g = toGrid(f.grid, p);
      const [nx, ny, nz] = f.dims;
      const x = Math.floor(g[0]), y = Math.floor(g[1]), z = Math.floor(g[2]);
      if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz || f.solid[x + nx * (y + ny * z)]) continue;
      const v = speedAt(f, g);
      const m = f.grid.frame;
      return [0, 1, 2].map((k) => m[0][k] * v[0] + m[1][k] * v[1] + m[2][k] * v[2]) as Vec3;
    }
    return null;
  }

  /** The speed (× the reference) shown as red. */
  private top(): number {
    if (this.mode === "tunnel" || !this.duct) return 1.6;
    if (this.room && kept.red === "past") return this.roomTop;
    return Math.max(1.2, (this.duct.fastest.speed / this.duct.vref) * 0.85);
  }

  /** The fastest air in the room past the outlets (× the reference). */
  private roomTop = 1;

  /** The view on the bodies and all the air worked out past them. */
  private fitAir(): void {
    const box = this.app.view.bounds();
    const l = this.lines?.geometry.getAttribute("position");
    const v = new Vector3();
    if (l) for (let i = 0; i < l.count; i++) box.expandByPoint(v.fromBufferAttribute(l, i));
    this.app.view.fitBox(box);
  }

  private clearSlice(): void {
    if (!this.sheet) return;
    this.app.view.overlay.remove(this.sheet);
    this.sheet.geometry.dispose();
    (this.sheet.material as MeshBasicMaterial).dispose();
    this.sheet = null;
  }

  /** The sheet through the air: squares coloured by its speed there, none where there is a wall. */
  private drawSlice(): void {
    this.clearSlice();
    const fs = this.fields();
    this.app.view.requestRender?.();
    if (!this.slice || !fs.length) return;
    const a = "xyz".indexOf(this.slice), b = (a + 1) % 3, c = (a + 2) % 3;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const f of fs)
      for (let k = 0; k < 8; k++) {
        const p = toWorld(f.grid, [k & 1 ? f.dims[0] : 0, k & 2 ? f.dims[1] : 0, k & 4 ? f.dims[2] : 0]);
        for (let q = 0; q < 3; q++) ((lo[q] = Math.min(lo[q], p[q])), (hi[q] = Math.max(hi[q], p[q])));
      }
    const step = Math.max(Math.min(...fs.map((f) => f.grid.h)), (hi[b] - lo[b]) / 220, (hi[c] - lo[c]) / 220);
    const nb = Math.max(1, Math.round((hi[b] - lo[b]) / step)), nc = Math.max(1, Math.round((hi[c] - lo[c]) / step));
    const at = lo[a] + (hi[a] - lo[a]) * Math.min(0.999, Math.max(0.001, this.sliceAt));
    const top = this.top();
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    for (let i = 0; i < nb; i++)
      for (let j = 0; j < nc; j++) {
        const p = [0, 0, 0] as Vec3;
        p[a] = at;
        p[b] = lo[b] + (i + 0.5) * step;
        p[c] = lo[c] + (j + 0.5) * step;
        const v = this.speedOf(fs, p);
        if (!v) continue;
        const h = heat(Math.min(1, Math.hypot(...v) / top));
        const n = pos.length / 3;
        for (const [s, t] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
          const q = [...p] as Vec3;
          q[b] += s * step;
          q[c] += t * step;
          pos.push(...q);
          col.push(...h);
        }
        idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
    if (!idx.length) return;
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
    g.setIndex(idx);
    this.sheet = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, transparent: true, opacity: 0.8, depthWrite: false }));
    this.sheet.name = "airflow-slice";
    this.sheet.renderOrder = 5;
    this.app.view.overlay.add(this.sheet);
  }

  /** The bodies coloured by the pressure next to them; the lines the air follows, coloured by its speed. */
  private draw(): void {
    this.clear();
    const d = this.done, r = this.duct;
    const tunnel = this.mode === "tunnel";
    if (tunnel ? !d : !r) return;
    if (this.showPressure) {
      // Tunnel: the pressure coefficient, −1.5 (pulling) blue … +1 (pushing) red. Through a part: Pa, lowest blue …
      // highest red.
      const grid = tunnel ? d!.grid : r!.grid;
      const res = tunnel ? d!.result : { dims: r!.dims, cp: r!.p, solid: r!.solid };
      let lo = -1.5, hi = 1;
      if (!tunnel) {
        lo = Infinity;
        hi = -Infinity;
        r!.p.forEach((v, i) => {
          if (!r!.solid[i]) ((lo = Math.min(lo, v)), (hi = Math.max(hi, v)));
        });
        if (!(hi > lo)) hi = lo + 1;
      }
      const ms = this.meshes();
      const total = ms.reduce((s, b) => s + b.positions.length, 0);
      const positions = new Float32Array(total);
      const colors = new Float32Array(total);
      const indices: number[] = [];
      const g0 = toGrid(grid, [0, 0, 0]);
      let at = 0;
      for (const b of ms) {
        const base = at / 3;
        positions.set(b.positions, at);
        for (let i = 0; i < b.positions.length; i += 3) {
          const p: Vec3 = [b.positions[i], b.positions[i + 1], b.positions[i + 2]];
          const g1 = toGrid(grid, [b.normals[i], b.normals[i + 1], b.normals[i + 2]]);
          const ng: Vec3 = [(g1[0] - g0[0]) * grid.h, (g1[1] - g0[1]) * grid.h, (g1[2] - g0[2]) * grid.h];
          const c = cpNear(res, toGrid(grid, p), ng);
          colors.set(heat((c - lo) / (hi - lo)), at + i);
        }
        for (const k of b.indices) indices.push(base + k);
        at += b.positions.length;
      }
      this.app.view.setGhost(true);
      this.app.view.setResultMesh({ positions, indices, colors });
    }
    // (Through a part: its own lines, then those of the room past its outlets.)
    const sets = tunnel ? [{ grid: d!.field.grid, lines: d!.lines }] : [{ grid: r!.grid, lines: r!.lines }, ...this.rooms()];
    if (this.showLines && sets.some((s) => s.lines.length)) {
      const top = this.top();
      const pos: number[] = [];
      const col: number[] = [];
      const time: number[] = [];
      let before: { p: Vec3; t: number }[] = [], ends: typeof before = [], set: unknown = null;
      for (const { grid, lines } of sets) for (const l of lines) {
        if (set !== lines) ((before = ends), (ends = []), (set = lines));
        // The time the air takes to each point (mm over speed, the speed × the reference); a line that goes on from one
        // of the part before it, from that one's end.
        const p0 = toWorld(grid, l.pts[0]);
        let from = 0, close = 3 * grid.h;
        for (const e of before) {
          const d = Math.hypot(e.p[0] - p0[0], e.p[1] - p0[1], e.p[2] - p0[2]);
          if (d < close) ((close = d), (from = e.t));
        }
        const at = [from];
        for (let k = 1; k < l.pts.length; k++) {
          const d = Math.hypot(l.pts[k][0] - l.pts[k - 1][0], l.pts[k][1] - l.pts[k - 1][1], l.pts[k][2] - l.pts[k - 1][2]);
          at.push(at[k - 1] + (d * grid.h) / Math.max(0.05, (l.speed[k] + l.speed[k - 1]) / 2));
        }
        for (let k = 0; k + 1 < l.pts.length; k++) {
          for (const j of [k, k + 1]) {
            pos.push(...toWorld(grid, l.pts[j]));
            // Slow blue → fast red.
            col.push(...heat(Math.min(1, l.speed[j] / top)));
            time.push(at[j]);
          }
        }
        ends.push({ p: toWorld(grid, l.pts[l.pts.length - 1]), t: at[at.length - 1] });
      }
      this.lineBase = new Float32Array(col);
      this.lineTime = new Float32Array(time);
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
      g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
      this.lines = new LineSegments(g, new LineBasicMaterial({ vertexColors: true, depthTest: true }));
      this.lines.renderOrder = 6;
      this.lines.name = "airflow-lines";
      this.app.view.overlay.add(this.lines);
    }
    this.drawSlice();
    this.startSmoke();
    this.app.view.requestRender?.();
  }

  // Smoke: specks let go where the air comes in, drifting with it (a step each frame), let go again once they leave or
  // stop.
  private seeds: Vec3[] = [];
  private specks: Float32Array = new Float32Array(0);
  private ages: Float32Array = new Float32Array(0);

  private stopSmoke(): void {
    if (this.smokeFrame) cancelAnimationFrame(this.smokeFrame);
    this.smokeFrame = 0;
    if (this.smokePts) {
      this.app.view.overlay.remove(this.smokePts);
      this.smokePts.geometry.dispose();
      (this.smokePts.material as PointsMaterial).dispose();
      this.smokePts = null;
    }
  }

  private startSmoke(): void {
    this.stopSmoke();
    const fs = this.fields();
    if (!fs.length) return this.app.view.requestRender?.();
    this.span = Math.max(...fs[0].dims) * fs[0].grid.h;
    let was = performance.now(), t = 0;
    // (The time shown: its own speed follows the slider, without a jump.)
    const clock = () => {
      const now = performance.now();
      t += (Math.min(100, now - was) / 1000) * kept.smokeSpeed;
      was = now;
      return t;
    };
    if (!this.smoke) {
      if (!this.flowing) return this.paintLines(null);
      const tick = () => {
        this.paintLines(clock());
        this.app.view.requestRender?.();
        this.smokeFrame = requestAnimationFrame(tick);
      };
      this.smokeFrame = requestAnimationFrame(tick);
      return;
    }
    this.seeds = (this.mode === "tunnel" ? (this.done?.lines ?? []) : (this.duct?.lines ?? [])).map((l) => toWorld(fs[0].grid, l.pts[0]));
    if (!this.seeds.length) return;
    const n = Math.round((this.room ? 3500 : 1500) * kept.smokeMuch);
    // Past the outlets the air slows so much that no speck let in at an inlet lived to see the far end (it looked as if
    // it had met a wall): some are let go all along the lines there, more where the air stays longer.
    this.along = [];
    let sum = 0;
    for (const { grid, lines } of this.rooms())
      for (const l of lines)
        for (let k = 1; k < l.pts.length; k++) {
          const d = Math.hypot(l.pts[k][0] - l.pts[k - 1][0], l.pts[k][1] - l.pts[k - 1][1], l.pts[k][2] - l.pts[k - 1][2]);
          sum += (d * grid.h) / Math.max(0.03, l.speed[k]);
          this.along.push({ p: toWorld(grid, l.pts[k]), h: grid.h, sum });
        }
    this.specks = new Float32Array(n * 3);
    this.ages = new Float32Array(n);
    for (let i = 0; i < n; i++) this.respawn(i, Math.random());
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3));
    // Each speck coloured by how fast the air takes it (as the lines).
    g.setAttribute("color", new BufferAttribute(new Float32Array(n * 3).fill(0.85), 3));
    this.smokePts = new Points(g, new PointsMaterial({ size: 4, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.85, depthTest: true }));
    this.smokePts.name = "airflow-smoke";
    this.smokePts.renderOrder = 7;
    this.app.view.overlay.add(this.smokePts);
    const step = () => {
      const before = t;
      this.moveSmoke(fs, clock() - before);
      this.paintLines(this.flowing ? t : null);
      this.app.view.requestRender?.();
      this.smokeFrame = requestAnimationFrame(step);
    };
    step();
  }

  /**
   * The lines' colours: as they are (`t` null), or lit where a pulse let go at the inlet every so often has come to
   * by `t` seconds - the pulses run with the air, bunching where it slows.
   */
  private paintLines(t: number | null): void {
    if (!this.lines) return;
    const a = this.lines.geometry.getAttribute("color") as BufferAttribute;
    if (t === null) {
      (a.array as Float32Array).set(this.lineBase);
      a.needsUpdate = true;
      return void this.app.view.requestRender?.();
    }
    // As fast as the smoke: the box crossed at the inlet's speed in about four seconds; a pulse every 1/6 of it.
    const rate = this.span / 4;
    const gap = this.span / 6;
    const arr = a.array as Float32Array;
    for (let i = 0; i < this.lineTime.length; i++) {
      const ph = ((this.lineTime[i] - t * rate) % gap + gap) % gap / gap;
      const w = 0.25 + 0.75 * Math.max(0, 1 - Math.abs(ph - 0.15) / 0.15);
      arr[i * 3] = this.lineBase[i * 3] * w;
      arr[i * 3 + 1] = this.lineBase[i * 3 + 1] * w;
      arr[i * 3 + 2] = this.lineBase[i * 3 + 2] * w;
    }
    a.needsUpdate = true;
  }

  /** Points along the lines past the outlets, each with the time the air takes as far as it, all of them added up. */
  private along: { p: Vec3; h: number; sum: number }[] = [];

  private respawn(i: number, age = 0): void {
    if (this.along.length && i % 2) {
      const want = Math.random() * this.along[this.along.length - 1].sum;
      let lo = 0, hi = this.along.length - 1;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (this.along[m].sum < want) lo = m + 1;
        else hi = m;
      }
      const { p, h } = this.along[lo];
      for (let k = 0; k < 3; k++) this.specks[i * 3 + k] = p[k] + (Math.random() - 0.5) * h;
      this.ages[i] = age || Math.random() * 0.5;
      return;
    }
    const s = this.seeds[Math.floor(Math.random() * this.seeds.length)];
    const d = (this.fields()[0]?.grid.h ?? 1) * 0.6;
    for (let k = 0; k < 3; k++) this.specks[i * 3 + k] = s[k] + (Math.random() - 0.5) * d;
    this.ages[i] = age;
  }

  /** The part's (the tunnel's) longest side in mm: what the smoke crosses in about four seconds. */
  private span = 1;

  /** The specks moved on by `sec` seconds of the time shown. */
  private moveSmoke(fs: FlowField[], sec: number): void {
    if (!this.smokePts) return;
    const dt = (this.span / 4) * sec;
    const out = this.smokePts.geometry.getAttribute("position") as BufferAttribute;
    const col = this.smokePts.geometry.getAttribute("color") as BufferAttribute;
    const top = this.top();
    // (Its life: long enough to get some way into the room past the outlets too.)
    const life = this.room ? 14 : 7;
    const n = this.ages.length;
    for (let i = 0; i < n; i++) {
      const p: Vec3 = [this.specks[i * 3], this.specks[i * 3 + 1], this.specks[i * 3 + 2]];
      const v = this.speedOf(fs, p);
      const m = v ? Math.hypot(...v) : 0;
      this.ages[i] += sec / life;
      if (!v || m < 1e-3 || this.ages[i] > 1) this.respawn(i);
      else for (let k = 0; k < 3; k++) this.specks[i * 3 + k] = p[k] + v[k] * dt;
      out.setXYZ(i, this.specks[i * 3], this.specks[i * 3 + 1], this.specks[i * 3 + 2]);
      const h = heat(Math.min(1, m / top));
      col.setXYZ(i, h[0], h[1], h[2]);
    }
    out.needsUpdate = true;
    col.needsUpdate = true;
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.worker?.terminate();
    this.worker = null;
    workCard("airflow", null);
    guideCard("airflow", null);
    this.clear();
    this.app.light(null);
    this.card(null);
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}
