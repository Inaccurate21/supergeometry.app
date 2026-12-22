// Laser on a round face (a rotary attachment): a cylinder's or cone's face, and what is on it (text wrapped round,
// a pattern's edges), as the laser sees it - along the side and round it, the round given in mm at the diameter the
// rotary is set to. Saved as SVG or DXF. A cone: the rotary tilted by its half angle, so its side lies level and the
// laser runs along it. Our own.
import type { FaceRef, Vec2 } from "../doc/types";
import type { RotaryFace } from "../kernel/unroll";
import { sketchToDXF } from "../io/dxf";
import { sketchToSVG } from "../io/svg";
import { saveFile } from "../io/save";
import { flatCurves } from "../sketch/flatCurves";
import { uid } from "../sketch/edit";
import type { PanelItem } from "../ui/ui";
import type { AppContext, Tool } from "./tool";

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

  private entities() {
    return this.face ? flatCurves(rotaryRuns(this.face, this.diameter), () => uid()) : [];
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
    const summary = lines.join("\n");
    this.app.ui.setHint(summary);
    if (this.preview) this.preview.innerHTML = f ? this.svgPreview() : "";
    const items: PanelItem[] = [
      { type: "note", text: summary },
      { type: "number", label: "Rotary's diameter", value: this.diameter, kind: "length", min: 0.1, onInput: (v: number) => v > 0 && ((this.diameter = v), this.show()) },
    ];
    if (f) {
      const name = "rotary";
      items.push({ type: "button", label: "Save SVG", icon: "sheet", primary: true, onClick: () => saveFile(new Blob([sketchToSVG(this.entities(), "Rotary")], { type: "image/svg+xml" }), `${name}.svg`) });
      items.push({ type: "button", label: "Save DXF", icon: "sheet", onClick: () => saveFile(new Blob([sketchToDXF(this.entities())], { type: "application/dxf" }), `${name}.dxf`) });
    }
    this.app.ui.showPanel({ title: "Laser on a Round Face", beta: true, items, onDone: () => this.app.setTool(null) });
  }

  private svgPreview(): string {
    const runs = rotaryRuns(this.face!, this.diameter);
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
