// Moulding Check: a part tapped, the rules for a part moulded in plastic shown together on it - walls thicker than the
// nominal one red, too thin orange, ribs thicker than 60% of the wall yellow, faces along the way the mould opens with
// less draft than asked blue - and said in the panel, with the direction, the draft and the wall it is judged by.

import { MOULD_PULLS, mouldCheck, mouldColours, RIB, THICK, THIN, wallsOf } from "../production/mouldCheck";
import { fmtLen } from "../units";
import type { ToolPointer } from "../view/input";
import type { AppContext, Tool } from "./tool";
import type { PanelItem } from "../ui/ui";

export class MouldCheckTool implements Tool {
  readonly id = "mouldCheck";
  private pull: keyof typeof MOULD_PULLS = "+z";
  private draft = 1;
  /** 0: the wall most of the skin has. */
  private wall = 0;
  private walls: { key: number; w: ReturnType<typeof wallsOf> } | null = null;
  private hid = false;

  constructor(
    private app: AppContext,
    private body: string,
  ) {}

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Moulding Check", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.show();
  }

  tap(p: ToolPointer): void {
    const hit = this.app.view.pick(p.x, p.y, { edges: false, vertices: false, profiles: false, planes: false, axes: false });
    if (hit?.kind !== "face") return;
    this.unhide();
    this.body = hit.body;
    this.walls = null;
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
      if (!this.walls || this.walls.key !== b.key) this.walls = { key: b.key, w: wallsOf(b) };
      const c = mouldCheck(b, { pull: MOULD_PULLS[this.pull], draft: this.draft, wall: this.wall || undefined }, this.walls.w);
      const mm2 = (a: number) => `${Math.round(a)} mm² (${c.total > 0 ? Math.round((a / c.total) * 100) : 0}%)`;
      const lines =
        c.wall === null
          ? ["Walls: not measured (an open surface?)"]
          : [
              `Nominal wall: ${fmtLen(c.wall, 2)}${this.wall ? "" : " (what most of its skin has)"}`,
              c.thick > 0.01 ? `Thicker than ${THICK} walls (sink marks, voids): ${mm2(c.thick)}, the thickest ${fmtLen(c.most ?? 0, 2)}` : "Nothing thicker than the wall allows",
              c.thin > 0.01 ? `Thinner than half a wall (may not fill): ${mm2(c.thin)}, the thinnest ${fmtLen(c.least ?? 0, 2)}` : "Nothing too thin",
              c.rib > 0.01 ? `Ribs or walls between ${Math.round(RIB * 100)}% and 90% of the wall (a rib that thick leaves a sink mark opposite): ${mm2(c.rib)}` : `Ribs: none thicker than ${Math.round(RIB * 100)}% of the wall`,
            ];
      lines.push(c.noDraft > 0.01 ? `Less than ${this.draft}° of draft along the way it comes out: ${mm2(c.noDraft)}` : `Every face along the way it comes out leans at least ${this.draft}°`);
      this.app.ui.setHint(lines.find((l) => /mm²/.test(l)) ?? lines[0]);
      items.push(...lines.map((text): PanelItem => ({ type: "note", text })));
      items.push(
        {
          type: "choice",
          label: "Comes out of the mould along",
          value: this.pull,
          options: Object.keys(MOULD_PULLS).map((id) => ({ id, label: id.replace("-", "−").toUpperCase() })),
          onChange: (v) => ((this.pull = v as keyof typeof MOULD_PULLS), this.show()),
        },
        { type: "number", label: "Least draft (degrees)", value: this.draft, kind: "number", min: 0, onInput: (v: number) => v >= 0 && v < 45 && ((this.draft = v), this.show()) },
        { type: "number", label: "Nominal wall (0: found)", value: this.wall, kind: "length", min: 0, onInput: (v: number) => v >= 0 && ((this.wall = v), this.show()) },
        { type: "note", text: `Red: thicker than ${THICK} walls · orange: thinner than ${THIN} · yellow: a rib too thick · blue: too little draft` },
      );
      this.app.view.setResultMesh(mouldColours(b, c.marks));
      if (!this.hid && !this.app.view.isHidden(this.body)) {
        this.app.view.setHidden([...this.app.store.doc.hidden, this.body]);
        this.hid = true;
      }
    }
    this.app.ui.showPanel({ title: "Moulding Check", items, onDone: () => this.app.setTool(null) });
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
