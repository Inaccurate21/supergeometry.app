// Curvature Comb: on edges of a body (or a sketch's curves), teeth square to the curve, as long as it is curved there.
// Where the teeth jump the bend jumps (two arcs of different radius meeting): the line through their tips shows how
// smoothly one curve runs into the next.

import type { EdgeRef, PlaneDef, SketchEntity, Vec3 } from "../doc/types";
import { toWorld } from "../geom";
import { entityPrims, samplePrim } from "../sketch/curves";
import { fmtLen } from "../units";
import { combOf, combSegments } from "../view/comb";
import type { AppContext, Tool } from "./tool";

/** Points along a sketch's curves, in space (one run per piece of each curve). */
export function sketchCurvePoints(entities: SketchEntity[], plane: PlaneDef): Vec3[][] {
  const out: Vec3[][] = [];
  for (const e of entities) {
    if (e.kind === "point") continue;
    for (const p of entityPrims(e)) {
      // (A line: two points, no teeth; an arc or a spline: densely.)
      const pts = samplePrim(p, 0, 1, p.t === "line" ? 1 : p.t === "spline" ? undefined : 120);
      if (pts.length >= 2) out.push(pts.map((uv) => toWorld(plane, uv)));
    }
  }
  return out;
}

/**
 * The combs of several curves, all at one scale (so a tighter bend on one shows longer than on another): the longest
 * tooth `size` × a fifth of the longest curve. The greatest curvature too.
 */
export function combsOf(curves: Vec3[][], size = 1): { segs: Float32Array; max: number } {
  let max = 0;
  let longest = 0;
  for (const c of curves) {
    const k = combOf(c, 0);
    max = Math.max(max, k.max);
    let l = 0;
    for (let i = 1; i < c.length; i++) l += Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1], c[i][2] - c[i - 1][2]);
    longest = Math.max(longest, l);
  }
  const scale = max > 0 ? (longest * 0.2 * size) / max : 0;
  const parts = curves.map((c) => combSegments(combOf(c, scale)));
  const segs = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    segs.set(p, at);
    at += p.length;
  }
  return { segs, max };
}

export function combNote(max: number): string {
  return max > 1e-9 ? `Tightest bend: radius ${fmtLen(1 / max)} (curvature ${max.toFixed(4)} 1/mm)` : "Straight: no bend";
}

/** The comb on body edges picked: the panel sizes the teeth. */
export class CombTool implements Tool {
  readonly id = "comb";
  private size = 1;
  private curves: Vec3[][] = [];
  private gone = false;

  constructor(
    private app: AppContext,
    private edges: EdgeRef[],
  ) {}

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Comb", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.curves = await this.app.kernel.query<Vec3[][]>([...this.app.store.features], "edgePoints", { edges: this.edges, n: 200 });
    } catch (err) {
      this.app.ui.toast(`No comb: ${err instanceof Error ? err.message : String(err)}`, "error");
      return this.app.setTool(null);
    }
    if (this.gone) return;
    this.draw();
  }

  private draw(): void {
    const { segs, max } = combsOf(this.curves, this.size);
    this.app.view.setCombs(segs);
    this.app.ui.setHint(combNote(max));
    this.app.ui.showPanel({
      title: "Curvature Comb",
      // (What it found, kept in sight: the hint line shows only warnings now.)
      items: [{ type: "note", text: combNote(max) }, { type: "slider", label: "Tooth length", value: this.size, min: 0.1, max: 4, step: 0.1, show: (v) => `×${v.toFixed(1)}`, onInput: (v) => ((this.size = v), this.app.view.setCombs(combsOf(this.curves, v).segs)) }],
      onDone: () => this.app.setTool(null),
    });
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.gone = true;
    this.app.view.setCombs(null);
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}
