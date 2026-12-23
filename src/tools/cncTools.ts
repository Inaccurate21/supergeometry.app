// Laser on a round face (a rotary attachment): a cylinder's or cone's face, and what is on it (text wrapped round,
// a pattern's edges), as the laser sees it - along the side and round it, the round given in mm at the diameter the
// rotary is set to. Saved as SVG or DXF. A cone: the rotary tilted by its half angle, so its side lies level and the
// laser runs along it. Our own.
import type { FaceRef, Vec2 } from "../doc/types";
import type { RotaryFace } from "../kernel/unroll";
import { wrappedRuns } from "../production/rotaryWrap";
import { entityPolylines } from "../sketch/curves";
import { sketchToDXF } from "../io/dxf";
import { sketchToSVG } from "../io/svg";
import { saveFile } from "../io/save";
import { flatCurves } from "../sketch/flatCurves";
import { uid } from "../sketch/edit";
import type { PanelItem } from "../ui/ui";
import type { AppContext, Tool } from "./tool";
import { settings } from "../settings";
import { turnGcode, turnMoves, turnTime, type P2, type TurnMove, type TurnSetup } from "../production/turning";

/** The face's edges for the laser: x along the side, y round it at the rotary's diameter `d` (mm). */
export function rotaryRuns(r: RotaryFace, d: number): Vec2[][] {
  return r.edges.map((l) => l.map(([x, a]) => [x, (a * d) / 2] as Vec2));
}

export class RotaryLaserTool implements Tool {
  readonly id = "rotaryLaser";
  private face: RotaryFace | null = null;
  private error = "";
  private diameter = 0;
  private preview: HTMLDivElement | null = null;

  constructor(
    private app: AppContext,
    private ref: FaceRef | null,
  ) {}

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Laser on a Round Face", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.preview = document.createElement("div");
    this.preview.className = "cut-preview";
    document.body.append(this.preview);
    this.show();
    void this.load();
  }

  private async load(): Promise<void> {
    if (!this.ref) {
      this.error = "Tap a round face (a cylinder's or a cone's) first";
      return this.show();
    }
    try {
      this.face = await this.app.kernel.query<RotaryFace | null>([...this.app.store.features], "rotary", { face: this.ref });
      if (!this.face) this.error = "Only a cylinder's or a cone's face goes on a rotary";
      // The rotary set to the face's own diameter (a cone's: at its middle).
      else this.diameter = Math.round((this.face.r0 + this.face.r1) * 100) / 100;
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err);
    }
    this.show();
  }

  /** A sketch drawn to be wrapped round the face (not cut into it), whose curves go to the laser too. */
  private sketch = "";

  /** Sketches that can be wrapped round this face: on a plane along its axis. */
  private sketches(): { id: string; name: string }[] {
    const f = this.face;
    if (!f?.axis) return [];
    return this.app.store.doc.features.flatMap((x) => (x.type === "sketch" && !x.suppressed && wrappedRuns(f, x.plane, [[[0, 0]]]) ? [{ id: x.id, name: x.name ?? "Sketch" }] : []));
  }

  /** The face's edges and the wrapped sketch's curves, [x, y] mm as the laser runs. */
  private runs(): Vec2[][] {
    const f = this.face;
    if (!f) return [];
    const out = rotaryRuns(f, this.diameter);
    const sk = this.sketch ? this.app.store.doc.features.find((x) => x.id === this.sketch) : undefined;
    if (sk?.type === "sketch") {
      const lines = sk.entities.filter((e) => !(e as { construction?: boolean }).construction).flatMap((e) => entityPolylines(e));
      const w = wrappedRuns(f, sk.plane, lines);
      if (w) out.push(...rotaryRuns({ ...f, edges: w }, this.diameter));
    }
    return out;
  }

  private entities() {
    return this.face ? flatCurves(this.runs(), () => uid()) : [];
  }

  private show(): void {
    const f = this.face;
    const lines = this.error
      ? [this.error]
      : !f
        ? ["Reading the face…"]
        : [
            f.kind === "cone"
              ? `A cone, Ø${+(2 * f.r0).toFixed(2)} to Ø${+(2 * f.r1).toFixed(2)} mm: tilt the rotary ${+f.half.toFixed(2)}° so its side lies level; X runs ${+f.side.toFixed(2)} mm along it.`
              : `A cylinder Ø${+(2 * f.r0).toFixed(2)} mm, ${+f.side.toFixed(2)} mm long (X along it).`,
            `Set the rotary to Ø${+this.diameter.toFixed(2)} mm: once round is ${+(Math.PI * this.diameter).toFixed(2)} mm of Y.`,
          ];
    // (One note a line: each its own Polish.)
    this.app.ui.setHint(lines[0]);
    if (this.preview) this.preview.innerHTML = f ? this.svgPreview() : "";
    const items: PanelItem[] = [
      ...lines.map((text): PanelItem => ({ type: "note", text })),
      { type: "number", label: "Rotary's diameter", value: this.diameter, kind: "length", min: 0.1, onInput: (v: number) => v > 0 && ((this.diameter = v), this.show()) },
    ];
    const sks = this.sketches();
    if (sks.length)
      items.push({
        type: "choice",
        label: "Also drawn round it (a sketch, wrapped)",
        list: true,
        value: this.sketch || "none",
        options: [{ id: "none", label: "Nothing" }, ...sks.map((x) => ({ id: x.id, label: x.name }))],
        onChange: (v) => ((this.sketch = v === "none" ? "" : v), this.show()),
      });
    if (f) {
      const name = "rotary";
      items.push({ type: "button", label: "Save SVG", icon: "sheet", primary: true, onClick: () => saveFile(new Blob([sketchToSVG(this.entities(), "Rotary")], { type: "image/svg+xml" }), `${name}.svg`) });
      items.push({ type: "button", label: "Save DXF", icon: "sheet", onClick: () => saveFile(new Blob([sketchToDXF(this.entities())], { type: "application/dxf" }), `${name}.dxf`) });
    }
    this.app.ui.showPanel({ title: "Laser on a Round Face", beta: true, items, onDone: () => this.app.setTool(null) });
  }

  private svgPreview(): string {
    const runs = this.runs();
    const all = runs.flat();
    const xs = all.map((p) => p[0]);
    const ys = all.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const pad = Math.max(x1 - x0, y1 - y0) * 0.05 + 1;
    const d = runs.map((l) => l.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(2)},${(-p[1]).toFixed(2)}`).join("")).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0 - pad} ${-(y1 + pad)} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet"><path class="mill-part" d="${d}"/></svg>`;
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.preview?.remove();
    this.preview = null;
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}

// ---------------------------------------------------------------- Turning (lathe)

interface LathePart {
  profile: P2[][];
  axis: number;
  length: number;
  radius: number;
  round: boolean;
}

/** Turning as a tool: tap a round part; its profile read off it, roughing and finishing passes drawn from the side,
 *  the setup on the card, the G-code saved. */
export class LatheTool implements Tool {
  readonly id = "lathe";
  private part: LathePart | null = null;
  private error = "";
  private preview: HTMLDivElement | null = null;

  constructor(
    private app: AppContext,
    private body: string,
  ) {}

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Turning", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.preview = document.createElement("div");
    this.preview.className = "cut-preview";
    document.body.append(this.preview);
    this.show();
    void this.load();
  }

  private async load(): Promise<void> {
    if (!this.body) {
      this.error = "Tap the round part to turn first";
      return this.show();
    }
    try {
      this.part = await this.app.kernel.query<LathePart>([...this.app.store.features], "latheProfile", { body: this.body });
      this.error = "";
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err);
    }
    this.show();
  }

  private show(): void {
    const s = settings.value.latheSetup;
    const set = (k: keyof TurnSetup, v: number | boolean) => (settings.set("latheSetup", { ...settings.value.latheSetup, [k]: v }), this.show());
    let plan: ReturnType<typeof turnMoves> | null = null;
    let fault = "";
    if (this.part)
      try {
        plan = turnMoves(this.part.profile, s);
      } catch (err) {
        fault = err instanceof Error ? err.message : String(err);
      }
    const t = plan ? turnTime(plan.moves, s) : null;
    const axis = this.part ? "XYZ"[this.part.axis] : "";
    const lines =
      this.error || fault
        ? [this.error || fault]
        : !this.part || !plan || !t
          ? ["Reading the part…"]
          : [
            `Round about ${axis}: ${+this.part.length.toFixed(2)} mm long, Ø${+(2 * this.part.radius).toFixed(2)} at most; stock Ø${+(2 * plan.stockR).toFixed(2)}`,
            `${plan.moves.filter((m) => m.kind === "rough").length} roughing passes · cut ${(t.cut / 1000).toFixed(2)} m · about ${Math.max(1, Math.round(t.minutes))} min`,
            ...(plan.moves.some((m) => m.kind === "thread") ? [s.thread?.inside ? `Thread in the bore: ${plan.moves.filter((m) => m.kind === "thread").length} passes (G32)` : `Thread: ${plan.moves.filter((m) => m.kind === "thread").length} passes (G32)`] : []),
            ...(s.nose ? [`Finishing written for a ${+s.nose.toFixed(3)} mm nose radius (its imaginary tip set on the control; no G41/G42 needed)`] : []),
            ...(plan.moves.some((m) => m.kind === "groove") ? [`Groove: ${plan.moves.filter((m) => m.kind === "groove").length} plunges`] : []),
            ...(plan.moves.some((m) => m.kind === "bore") ? [`Boring: ${plan.moves.filter((m) => m.kind === "bore").length} passes`] : []),
            "X a diameter; Z 0 the part's free end (its high end along the axis), the chuck toward Z-.",
          ];
    this.app.ui.setHint(lines[0]);
    if (this.preview) this.preview.innerHTML = plan ? this.svg(plan.moves, plan.stockR, plan.length) : "";
    const num = (label: string, k: "stock" | "depth" | "finish" | "feed" | "rpm", min = 0): PanelItem => ({ type: "number", label, value: s[k], kind: k === "feed" || k === "rpm" ? "number" : "length", min, onInput: (v: number) => v >= min && set(k, v) });
    const items: PanelItem[] = [
      ...lines.map((text): PanelItem => ({ type: "note", text })),
      num("Stock on the radius", "stock"),
      num("Pass depth (radius)", "depth", 0.01),
      num("Finishing allowance", "finish"),
      num("Feed (mm/min)", "feed", 1),
      num("Spindle (rpm)", "rpm", 1),
      { type: "toggle", label: "Face the end first", value: s.face, onChange: (v) => set("face", v) },
      { type: "number", label: "Insert nose radius (0: sharp)", value: s.nose ?? 0, kind: "length", min: 0, onInput: (v: number) => v >= 0 && (settings.set("latheSetup", { ...settings.value.latheSetup, nose: v || undefined }), this.show()) },
    ];
    // A thread, a groove, the bore (each on or off; its sizes when on).
    const len = this.part?.length ?? 20;
    const put = (k: "thread" | "groove", v: unknown) => (settings.set("latheSetup", { ...settings.value.latheSetup, [k]: v }), this.show());
    items.push({ type: "toggle", label: "Thread", value: !!s.thread, onChange: (on) => put("thread", on ? { from: 0, length: Math.min(10, +len.toFixed(2)), pitch: 1.5, passes: 6 } : undefined) });
    if (s.thread) {
      const th = s.thread;
      const tn = (label: string, k: "from" | "length" | "pitch" | "passes", min: number, kind: "length" | "number" = "length"): PanelItem => ({ type: "number", label, value: th[k], kind, min, onInput: (v: number) => v >= min && put("thread", { ...th, [k]: v }) });
      items.push(
        { type: "choice", label: "Thread on", value: th.inside ? "in" : "out", options: [{ id: "out", label: "The outside" }, { id: "in", label: "In the bore" }], onChange: (v) => put("thread", { ...th, inside: v === "in" || undefined }) },
        tn("Thread from the end", "from", 0),
        tn("Thread length", "length", 0.1),
        tn("Pitch", "pitch", 0.1),
        tn("Passes", "passes", 1, "number"),
      );
    }
    items.push({ type: "toggle", label: "Groove", value: !!s.groove, onChange: (on) => put("groove", on ? { at: +(len / 2).toFixed(2), width: 3, depth: 1, tool: 3 } : undefined) });
    if (s.groove) {
      const g = s.groove;
      const gn = (label: string, k: keyof typeof g, min: number): PanelItem => ({ type: "number", label, value: g[k], kind: "length", min, onInput: (v: number) => v >= min && put("groove", { ...g, [k]: v }) });
      items.push(gn("Groove middle from the end", "at", 0), gn("Groove width", "width", 0.1), gn("Groove depth", "depth", 0.01), gn("Tool width", "tool", 0.1));
    }
    items.push({ type: "number", label: "Bore from a pilot hole Ø (0: no boring)", value: s.pilot ?? 0, kind: "length", min: 0, onInput: (v: number) => v >= 0 && (settings.set("latheSetup", { ...settings.value.latheSetup, pilot: v || undefined }), this.show()) });
    if (plan) items.push({ type: "button", label: "Save G-code", icon: "play", primary: true, onClick: () => saveFile(new Blob([turnGcode(plan!.moves, plan!.stockR, s, `superGeometry turning: ${this.app.view.body(this.body)?.name ?? "part"}`)], { type: "text/plain" }), "turning.gcode") });
    this.app.ui.showPanel({ title: "Turning", beta: true, items, onDone: () => this.app.setTool(null) });
  }

  /** From the side: the stock, the part's profile, the passes (Z across, the radius up). */
  private svg(moves: TurnMove[], stockR: number, length: number): string {
    const pad = Math.max(2, stockR * 0.1);
    const vb = `${-length - pad} ${-(stockR + pad)} ${length + 2 * pad} ${stockR + 2 * pad}`;
    const path = (pts: P2[]) => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(3)},${(-p[1]).toFixed(3)}`).join("");
    const stock = `<path class="mill-part" d="M0,0L0,${-stockR}L${-length},${-stockR}L${-length},0Z" style="fill:none;stroke-dasharray:1 1"/>`;
    const cuts = moves.map((m) => `<path class="mill-${m.kind === "finish" || m.kind === "thread" ? "wall" : m.kind === "face" || m.kind === "groove" || m.kind === "bore" ? "outline" : "clear"}" d="${path(m.pts)}"/>`).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">${stock}${cuts}</svg>`;
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.preview?.remove();
    this.preview = null;
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}
