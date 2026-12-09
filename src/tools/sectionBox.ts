// Section Box: the view cut down to a box - only what lies inside it shows (the inside of a crowded assembly, one
// corner of a part). Six sliders move its faces; it stays on after the card is closed, until removed.

import type { Vec3 } from "../doc/types";
import { fmtLen } from "../units";
import type { AppContext, Tool } from "./tool";

export interface BoxHost extends AppContext {
  sectionBox: [Vec3, Vec3] | null;
  setSectionBox(b: [Vec3, Vec3] | null): void;
}

/** Everything on show, its box (with a little room round it); null: nothing there. */
export function modelBox(app: AppContext): [Vec3, Vec3] | null {
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const b of app.view.bodyList) {
    const p = b.positions;
    for (let i = 0; i < p.length; i += 3)
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], p[i + k]);
        hi[k] = Math.max(hi[k], p[i + k]);
      }
  }
  if (!Number.isFinite(lo[0])) return null;
  const pad = Math.max(1, Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 0.02);
  return [lo.map((v) => v - pad) as Vec3, hi.map((v) => v + pad) as Vec3];
}

/** The box with one face moved (`side` 0: the low face, 1: the high), never past the other. */
export function movedBox(b: [Vec3, Vec3], axis: number, side: 0 | 1, v: number): [Vec3, Vec3] {
  const out: [Vec3, Vec3] = [[...b[0]] as Vec3, [...b[1]] as Vec3];
  const gap = 0.01;
  out[side][axis] = side ? Math.max(v, b[0][axis] + gap) : Math.min(v, b[1][axis] - gap);
  return out;
}

export class SectionBoxTool implements Tool {
  readonly id = "sectionBox";
  private range: [Vec3, Vec3] | null = null;

  constructor(private app: BoxHost) {}

  enter(): void {
    this.range = modelBox(this.app);
    if (!this.range) {
      this.app.ui.toast("Nothing to cut: no bodies");
      return this.app.setTool(null);
    }
    this.app.setSectionBox(this.app.sectionBox ?? this.range);
    this.app.ui.setTools([{ id: "exit", label: "Close Section Box", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.app.ui.setBottom(this.app.bottomTools());
    this.app.ui.setHint("Move the box's faces: only what is inside the box shows. It stays on until you remove it.");
    this.show();
  }

  private show(): void {
    const r = this.range!;
    const b = this.app.sectionBox ?? r;
    const step = Math.max(0.1, Math.round(Math.max(r[1][0] - r[0][0], r[1][1] - r[0][1], r[1][2] - r[0][2]) / 200) || 0.1);
    const rows = (["X", "Y", "Z"] as const).flatMap((name, axis) =>
      ([0, 1] as const).map((side) => ({
        type: "slider" as const,
        label: `${name} ${side ? "max" : "min"}`,
        value: b[side][axis],
        min: r[0][axis],
        max: r[1][axis],
        step,
        show: (v: number) => fmtLen(v),
        onInput: (v: number) => this.app.setSectionBox(movedBox(this.app.sectionBox ?? r, axis, side, v)),
      })),
    );
    this.app.ui.showPanel({
      title: "Section Box",
      items: [
        ...rows,
        { type: "button", label: "Whole model", icon: "fit", onClick: () => (this.app.setSectionBox(r), this.show()) },
        { type: "button", label: "Remove the box", icon: "trash", onClick: () => (this.app.setSectionBox(null), this.app.setTool(null)) },
      ],
      onDone: () => this.app.setTool(null),
    });
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}
