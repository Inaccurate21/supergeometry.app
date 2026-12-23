// Print Check: a part tapped, everything a print would have trouble with shown together on it (overhangs red, thin
// walls orange, both purple) and said in the panel - with the angle and the wall it is judged by. The walls are
// judged from the layers, as a slicer cuts the part (layers.ts, off the page's thread): what a wall-wide line cannot
// go along in a layer is thin, and a piece of a layer with nothing under it starts in mid-air.

import { markColours, printCheck } from "../production/printCheck";
import { settings } from "../settings";
import { fmtLen } from "../units";
import { tr } from "../i18n";
import type { LayerCheck } from "../production/layers";
import type { LayersJob } from "../production/layersWorker";
import type { ToolPointer } from "../view/input";
import type { AppContext, Tool } from "./tool";
import type { PanelItem } from "../ui/ui";

export class PrintCheckTool implements Tool {
  readonly id = "printCheck";
  private lean = settings.value.overhangAngle ?? 45;
  private wall = 0.8;
  private layer = 0.2;
  /** The layers looked at: for which mesh, wall and layer height; the worker at it and how far it has got. */
  private layers: { key: string; r: LayerCheck } | null = null;
  private worker: Worker | null = null;
  private working = "";
  private progress = 0;
  private hid = false;

  constructor(
    private app: AppContext,
    private body: string,
  ) {}

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Print Check", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.show();
  }

  tap(p: ToolPointer): void {
    const hit = this.app.view.pick(p.x, p.y, { edges: false, vertices: false, profiles: false, planes: false, axes: false });
    if (hit?.kind !== "face") return;
    this.unhide();
    this.body = hit.body;
    this.layers = null;
    this.show();
  }

  private unhide(): void {
    if (!this.hid) return;
    this.app.view.setHidden(this.app.store.doc.hidden.filter((h) => h !== this.body));
    this.hid = false;
  }

  private show(): void {
    const b = this.body ? this.app.view.body(this.body) : null;
    const items: PanelItem[] = [];
    if (!b) {
      this.app.ui.setHint("Tap the part to check");
      this.app.view.setResultMesh(null);
      items.push({ type: "note", text: "Tap the part to check" });
    } else {
      const key = `${b.key}:${this.wall}:${this.layer}`;
      if (this.layers?.key !== key && this.working !== key) this.slice(b, key);
      const L = this.layers?.key === key ? this.layers.r : null;
      const c = printCheck(b, null, { lean: this.lean, wall: this.wall, bed: settings.value.printBed });
      const pc = (a: number) => (c.total > 0 ? Math.round((a / c.total) * 100) : 0);
      const low = L?.islands.length ? L.islands.reduce((a, i) => (i.z < a.z ? i : a)) : null;
      const lines = [
        c.overhang > 0.01 ? `Overhangs: ${Math.round(c.overhang)} mm² (${pc(c.overhang)}% of its skin) need support${c.bridge > 0.01 ? `, ${Math.round(c.bridge)} mm² of them flat (bridges)` : ""}` : "No overhangs: it prints without support",
        !L
          ? `${tr("Walls: cutting it into layers…")} ${Math.round(this.progress * 100)}%`
          : L.thinnest === null
            ? `Walls: nothing thinner than ${fmtLen(this.wall, 2)} in any layer - fine`
            : `Thin walls: ${Math.round(L.thinArea)} mm² thinner than ${fmtLen(this.wall, 2)} (the thinnest ${fmtLen(L.thinnest, 2)})`,
        ...(!L ? [] : !low ? ["Nothing starts in mid-air"] : L.islands.length === 1 ? [`Starts in mid-air: one place, ${fmtLen(low.z, 2)} up (${Math.round(low.area)} mm²) - it needs support under it`] : [`Starts in mid-air: ${L.islands.length} places, the lowest ${fmtLen(low.z, 2)} up (${Math.round(low.area)} mm²) - they need support under them`]),
        c.contact > 0.01 ? `On the bed: ${Math.round(c.contact)} mm²` : "Nothing of it lies flat on the bed: it needs a brim or support",
        c.fits ? (c.turned ? "It fits the bed turned a quarter" : "It fits the bed") : `It does not fit the bed (${settings.value.printBed.join(" × ")} mm)`,
        ...(L ? [`Judged from ${L.layers} layers ${fmtLen(L.step, 2)} apart`] : []),
      ];
      // (The thin walls from the layers, when they are in: orange, or purple where an overhang too.)
      if (L) for (let t = 0; t < c.marks.length; t++) if (L.marks[t]) c.marks[t] |= 2;
      this.app.ui.setHint(lines[0]);
      items.push(...lines.map((text): PanelItem => ({ type: "note", text })));
      items.push(
        { type: "number", label: "Support past (degrees from upright)", value: this.lean, kind: "number", min: 0, onInput: (v: number) => v > 0 && v < 90 && ((this.lean = v), this.show()) },
        { type: "number", label: "Thinnest wall", value: this.wall, kind: "length", min: 0.05, onInput: (v: number) => v > 0 && ((this.wall = v), this.show()) },
        { type: "number", label: "Layer height", value: this.layer, kind: "length", min: 0.02, onInput: (v: number) => v >= 0.02 && ((this.layer = v), this.show()) },
        { type: "note", text: "Red: overhangs · orange: thin walls · purple: both" },
      );
      this.app.view.setResultMesh(markColours(b, c.marks));
      if (!this.hid && !this.app.view.isHidden(this.body)) {
        this.app.view.setHidden([...this.app.store.doc.hidden, this.body]);
        this.hid = true;
      }
    }
    this.app.ui.showPanel({ title: "Print Check", items, onDone: () => this.app.setTool(null) });
  }

  /** The part cut into layers in a worker; shown again when it is done. */
  private slice(b: { positions: Float32Array; indices: ArrayLike<number> }, key: string): void {
    this.worker?.terminate();
    const job: LayersJob = { positions: Float32Array.from(b.positions), indices: Uint32Array.from(b.indices), wall: this.wall, layer: this.layer };
    const w = new Worker(new URL("../production/layersWorker.ts", import.meta.url), { type: "module" });
    this.worker = w;
    this.working = key;
    this.progress = 0;
    w.onmessage = (e: MessageEvent<{ progress?: number; done?: LayerCheck; error?: string }>) => {
      if (this.worker !== w) return;
      if (e.data.progress !== undefined) {
        this.progress = e.data.progress;
        return this.show();
      }
      w.terminate();
      this.worker = null;
      this.working = "";
      if (e.data.error) this.app.ui.toast(`${tr("Could not cut it into layers")}: ${tr(e.data.error)}`, "error");
      if (e.data.done) this.layers = { key, r: e.data.done };
      this.show();
    };
    w.onerror = () => {
      if (this.worker !== w) return;
      this.worker = null;
      this.working = "";
      this.app.ui.toast("Could not cut it into layers", "error");
    };
    w.postMessage(job, [job.positions.buffer, job.indices.buffer]);
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.worker?.terminate();
    this.worker = null;
    this.app.view.setResultMesh(null);
    this.unhide();
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}
