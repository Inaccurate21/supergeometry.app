// Render: a photograph-like picture of the model as the view looks at it (src/view/render.ts). The view can be
// turned between pictures; each is shown and saved as a PNG.

import { materialOf } from "../bim/materials";
import { saveFile } from "../io/save";
import type { PanelItem } from "../ui/ui";
import { lookOf, renderPicture, type Backdrop, type Finish } from "../view/render";
import type { AppContext, Tool } from "./tool";

const SIZES: Record<string, [number, number] | null> = { view: null, hd: [1280, 720], fhd: [1920, 1080], sq: [1600, 1600], uhd: [3840, 2160] };
const QUALITY: Record<string, number> = { draft: 16, good: 48, best: 128 };

export class RenderTool implements Tool {
  readonly id = "render";
  private size = "fhd";
  private quality = "good";
  private backdrop: Backdrop = "studio";
  private finish: Finish = "auto";
  private floor = true;
  private picture: HTMLCanvasElement | null = null;
  private busy = 0;
  private stop = false;
  private preview: HTMLDivElement | null = null;
  private gone = false;

  constructor(private app: AppContext) {}

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Render", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.preview = document.createElement("div");
    this.preview.className = "render-preview";
    document.body.append(this.preview);
    this.show();
  }

  private dims(): [number, number] {
    const s = SIZES[this.size];
    if (s) return s;
    const c = this.app.view.canvas;
    return [Math.max(64, c.clientWidth * 2), Math.max(64, c.clientHeight * 2)];
  }

  private async run(): Promise<void> {
    if (this.busy) return;
    const parts = this.app.view.renderables().map((r) => ({ geometry: r.geometry, matrix: r.matrix, look: lookOf(r.color, r.opacity, materialOf(this.app.store.doc, r.id), this.finish) }));
    if (!parts.length) {
      this.app.ui.toast("Nothing to render: no body is shown", "error");
      return;
    }
    const [w, h] = this.dims();
    this.stop = false;
    this.busy = 0.001;
    this.show();
    try {
      this.picture = await renderPicture(parts, {
        width: w,
        height: h,
        samples: QUALITY[this.quality],
        backdrop: this.backdrop,
        floor: this.floor,
        camera: this.app.view.camera,
        progress: (d) => {
          this.busy = d;
          this.app.ui.setHint(`Rendering… ${Math.round(d * 100)}%`);
          return !this.stop && !this.gone;
        },
      });
    } catch (err) {
      this.app.ui.toast(`Could not render: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
    this.busy = 0;
    if (this.gone) return;
    if (this.preview) {
      this.preview.replaceChildren();
      if (this.picture) {
        const img = document.createElement("img");
        img.src = this.picture.toDataURL("image/png");
        img.alt = "Render";
        this.preview.append(img);
      }
    }
    this.show();
  }

  private save(): void {
    const c = this.picture;
    if (!c) return;
    c.toBlob((b) => b && saveFile(b, `${(this.app.store.doc.name || "render").replace(/[\\/:*?"<>|]+/g, "_")}.png`), "image/png");
  }

  private show(): void {
    const [w, h] = this.dims();
    this.app.ui.setHint(this.busy ? `Rendering… ${Math.round(this.busy * 100)}%` : this.picture ? `${this.picture.width} × ${this.picture.height} px. Turn the view and render again, or save it.` : "Turn the view to the picture you want, then Render.");
    const choice = (label: string, value: string, options: [string, string][], set: (v: string) => void): PanelItem => ({ type: "choice", label, value, options: options.map(([id, l]) => ({ id, label: l })), onChange: (v) => (set(v), this.show()) });
    const items: PanelItem[] = [
      choice("Size", this.size, [["view", "As the view"], ["hd", "1280 × 720"], ["fhd", "1920 × 1080"], ["sq", "1600 × 1600"], ["uhd", "3840 × 2160"]], (v) => (this.size = v)),
      choice("Quality", this.quality, [["draft", "Draft"], ["good", "Good"], ["best", "Best"]], (v) => (this.quality = v)),
      choice("Backdrop", this.backdrop, [["studio", "Studio grey"], ["white", "White"], ["dark", "Dark"], ["transparent", "Transparent"]], (v) => (this.backdrop = v as Backdrop)),
      choice("Finish", this.finish, [["auto", "By material"], ["polished", "Polished"], ["satin", "Satin"], ["matte", "Matte"]], (v) => (this.finish = v as Finish)),
      { type: "toggle", label: "Shadow on the floor", value: this.floor, onChange: (v) => ((this.floor = v), this.show()) },
      this.busy
        ? { type: "button", label: "Stop", icon: "exit", onClick: () => (this.stop = true) }
        : { type: "button", label: `Render (${w} × ${h})`, icon: "play", primary: true, onClick: () => void this.run() },
    ];
    if (this.picture && !this.busy) items.push({ type: "button", label: "Save PNG", icon: "sheet", onClick: () => this.save() });
    this.app.ui.showPanel({ title: "Render", beta: true, items, onDone: () => this.app.setTool(null) });
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.gone = true;
    this.preview?.remove();
    this.preview = null;
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}
