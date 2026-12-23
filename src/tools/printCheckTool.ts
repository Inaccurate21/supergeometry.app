// Print Check: a part tapped, everything a print would have trouble with shown together on it (overhangs red, thin
// walls orange, both purple) and said in the panel - with the angle and the wall it is judged by.

import { markColours, printCheck } from "../production/printCheck";
import { settings } from "../settings";
import { fmtLen } from "../units";
import { thicknessOf } from "../view/analysis";
import type { ToolPointer } from "../view/input";
import type { AppContext, Tool } from "./tool";
import type { PanelItem } from "../ui/ui";

export class PrintCheckTool implements Tool {
  readonly id = "printCheck";
  private lean = settings.value.overhangAngle ?? 45;
  private wall = 0.8;
  private thick: { key: number; t: Float32Array } | null = null;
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
    this.thick = null;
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
      if (!this.thick || this.thick.key !== b.key) this.thick = { key: b.key, t: thicknessOf(b.positions, b.normals, b.indices) };
      const c = printCheck(b, this.thick.t, { lean: this.lean, wall: this.wall, bed: settings.value.printBed });
      const pc = (a: number) => (c.total > 0 ? Math.round((a / c.total) * 100) : 0);
      const lines = [
        c.overhang > 0.01 ? `Overhangs: ${Math.round(c.overhang)} mm² (${pc(c.overhang)}% of its skin) need support${c.bridge > 0.01 ? `, ${Math.round(c.bridge)} mm² of them flat (bridges)` : ""}` : "No overhangs: it prints without support",
        c.thinnest === null ? "Walls: not measured" : c.thinArea > 0.01 ? `Thin walls: ${Math.round(c.thinArea)} mm² thinner than ${fmtLen(this.wall, 2)} (the thinnest ${fmtLen(c.thinnest, 2)})` : `Walls: the thinnest ${fmtLen(c.thinnest, 2)} - fine`,
        c.contact > 0.01 ? `On the bed: ${Math.round(c.contact)} mm²` : "Nothing of it lies flat on the bed: it needs a brim or support",
        c.fits ? (c.turned ? "It fits the bed turned a quarter" : "It fits the bed") : `It does not fit the bed (${settings.value.printBed.join(" × ")} mm)`,
      ];
      this.app.ui.setHint(lines[0]);
      items.push(...lines.map((text): PanelItem => ({ type: "note", text })));
      items.push(
        { type: "number", label: "Support past (degrees from upright)", value: this.lean, kind: "number", min: 0, onInput: (v: number) => v > 0 && v < 90 && ((this.lean = v), this.show()) },
        { type: "number", label: "Thinnest wall", value: this.wall, kind: "length", min: 0.05, onInput: (v: number) => v > 0 && ((this.wall = v), this.show()) },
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

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.app.view.setResultMesh(null);
    this.unhide();
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}
