// Section Box: the view cut down to a box - only what lies inside it shows (the inside of a crowded assembly, one
// corner of a part). Six sliders move its faces; it stays on after the card is closed, until removed.

import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments } from "three";
import type { Vec3 } from "../doc/types";
import { fmtLen } from "../units";
import type { AppContext, Tool } from "./tool";

export interface BoxHost extends AppContext {
  sectionBox: [Vec3, Vec3] | null;
  setSectionBox(b: [Vec3, Vec3] | null): void;
}

/** Everything on show (or only these bodies), its box (with a little room round it); null: nothing there. */
export function modelBox(app: AppContext, only?: Set<string>): [Vec3, Vec3] | null {
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const b of app.view.bodyList) {
    if (only && !only.has(b.id)) continue;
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

/** The box moved as a whole so its middle is at `c` on `axis` (its size kept, kept inside `r`). */
export function centredBox(b: [Vec3, Vec3], r: [Vec3, Vec3], axis: number, c: number): [Vec3, Vec3] {
  const out: [Vec3, Vec3] = [[...b[0]] as Vec3, [...b[1]] as Vec3];
  const half = (b[1][axis] - b[0][axis]) / 2;
  const m = Math.max(r[0][axis] + half, Math.min(r[1][axis] - half, c));
  out[0][axis] = m - half;
  out[1][axis] = m + half;
  return out;
}

/** The box made bigger (k > 1) or smaller about its middle, never past `r` nor thinner than a hair. */
export function scaledBox(b: [Vec3, Vec3], r: [Vec3, Vec3], k: number): [Vec3, Vec3] {
  const out: [Vec3, Vec3] = [[0, 0, 0], [0, 0, 0]];
  for (let a = 0; a < 3; a++) {
    const m = (b[0][a] + b[1][a]) / 2;
    const h = Math.max(0.01, ((b[1][a] - b[0][a]) / 2) * k);
    out[0][a] = Math.max(r[0][a], m - h);
    out[1][a] = Math.min(r[1][a], m + h);
  }
  return out;
}

/** Half of the model kept: the low (side 0) or high half along an axis, the rest of the box whole. */
export function halfBox(r: [Vec3, Vec3], axis: number, side: 0 | 1): [Vec3, Vec3] {
  const out: [Vec3, Vec3] = [[...r[0]] as Vec3, [...r[1]] as Vec3];
  const m = (r[0][axis] + r[1][axis]) / 2;
  if (side) out[0][axis] = m;
  else out[1][axis] = m;
  return out;
}

export class SectionBoxTool implements Tool {
  readonly id = "sectionBox";
  private range: [Vec3, Vec3] | null = null;
  private outline: LineSegments | null = null;
  /** The sliders move the box's faces, or the whole box. */
  private moveWhole = false;

  constructor(private app: BoxHost) {}

  enter(): void {
    this.range = modelBox(this.app);
    if (!this.range) {
      this.app.ui.toast("Nothing to cut: no bodies");
      return this.app.setTool(null);
    }
    this.app.setSectionBox(this.app.sectionBox ?? this.range);
    this.draw();
    this.app.ui.setTools([{ id: "exit", label: "Close Section Box", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.app.ui.setBottom(this.app.bottomTools());
    this.app.ui.setHint("Move the box's faces: only what is inside the box shows. It stays on until you remove it.");
    this.show();
  }

  private set(b: [Vec3, Vec3] | null): void {
    this.app.setSectionBox(b);
    this.draw();
  }

  /** The box's edges on the view while its card is open. */
  private draw(): void {
    const b = this.app.sectionBox;
    if (!b) {
      this.outline?.removeFromParent();
      return;
    }
    const [l, h] = b;
    const c = (i: number): Vec3 => [i & 1 ? h[0] : l[0], i & 2 ? h[1] : l[1], i & 4 ? h[2] : l[2]];
    const pairs = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const pts = pairs.flatMap(([a, z]) => [...c(a), ...c(z)]);
    if (!this.outline) {
      this.outline = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.9, depthTest: false }));
      this.outline.renderOrder = 10;
    }
    this.outline.geometry.setAttribute("position", new Float32BufferAttribute(pts, 3));
    this.outline.geometry.computeBoundingSphere();
    if (!this.outline.parent) this.app.view.overlay.add(this.outline);
    this.app.view.requestRender();
  }

  /** The bodies picked (a face or an edge picks its body). */
  private picked(): Set<string> {
    const ids = new Set<string>();
    for (const s of this.app.selection) if ("body" in s && typeof s.body === "string") ids.add(s.body);
    return ids;
  }

  private show(): void {
    const r = this.range!;
    const b = this.app.sectionBox ?? r;
    const step = Math.max(0.1, Math.round(Math.max(r[1][0] - r[0][0], r[1][1] - r[0][1], r[1][2] - r[0][2]) / 200) || 0.1);
    const rows = this.moveWhole
      ? (["X", "Y", "Z"] as const).map((name, axis) => ({
          type: "slider" as const,
          label: `${name} middle`,
          value: (b[0][axis] + b[1][axis]) / 2,
          min: r[0][axis],
          max: r[1][axis],
          step,
          show: (v: number) => fmtLen(v),
          onInput: (v: number) => this.set(centredBox(this.app.sectionBox ?? r, r, axis, v)),
        }))
      : (["X", "Y", "Z"] as const).flatMap((name, axis) =>
          ([0, 1] as const).map((side) => ({
            type: "slider" as const,
            label: `${name} ${side ? "max" : "min"}`,
            value: b[side][axis],
            min: r[0][axis],
            max: r[1][axis],
            step,
            show: (v: number) => fmtLen(v),
            onInput: (v: number) => this.set(movedBox(this.app.sectionBox ?? r, axis, side, v)),
          })),
        );
    const size = (["X", "Y", "Z"] as const).map((n, a) => `${n} ${fmtLen(b[1][a] - b[0][a])}`).join(" · ");
    this.app.ui.showPanel({
      title: "Section Box",
      items: [
        { type: "toggle", label: "Move the whole box", value: this.moveWhole, onChange: (v) => ((this.moveWhole = v), this.show()) },
        ...rows,
        {
          type: "choice",
          label: "Keep half",
          value: "",
          options: [
            { id: "", label: "-" },
            { id: "x0", label: "X−" },
            { id: "x1", label: "X+" },
            { id: "y0", label: "Y−" },
            { id: "y1", label: "Y+" },
            { id: "z0", label: "Z−" },
            { id: "z1", label: "Z+" },
          ],
          onChange: (v) => v && (this.set(halfBox(r, "xyz".indexOf(v[0]), v[1] === "1" ? 1 : 0)), this.show()),
        },
        { type: "button", label: "Smaller", icon: "foldDown", onClick: () => (this.set(scaledBox(this.app.sectionBox ?? r, r, 0.8)), this.show()) },
        { type: "button", label: "Bigger", icon: "foldUp", onClick: () => (this.set(scaledBox(this.app.sectionBox ?? r, r, 1.25)), this.show()) },
        {
          type: "button",
          label: "Round what is picked",
          icon: "pointer",
          onClick: () => {
            const ids = this.picked();
            const box = ids.size ? modelBox(this.app, ids) : null;
            if (!box) return this.app.ui.toast("Pick a body (or a face or edge of one) first");
            this.set(box);
            this.show();
          },
        },
        { type: "button", label: "Whole model", icon: "fit", onClick: () => (this.set(r), this.show()) },
        { type: "button", label: "Remove the box", icon: "trash", onClick: () => (this.set(null), this.app.setTool(null)) },
      ],
      onDone: () => this.app.setTool(null),
    });
    this.app.ui.setHint(`The box: ${size}. Only what is inside it shows; it stays on until you remove it.`);
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.outline?.removeFromParent();
    this.outline?.geometry.dispose();
    (this.outline?.material as LineBasicMaterial | undefined)?.dispose();
    this.outline = null;
    this.app.view.requestRender();
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}
