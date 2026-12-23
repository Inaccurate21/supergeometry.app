// Airflow (a wind tunnel): the bodies picked put in moving air - which way it blows, how fast, how fine the grid - and
// the flow worked out (analysis/airflow.ts, in a worker). The result: the pressure on the bodies in colour (red where
// the air pushes, blue where it pulls), lines the air follows round them coloured by its speed, and the drag and the
// forces across it as coefficients and as newtons at the speed given.

import { BufferAttribute, BufferGeometry, LineBasicMaterial, LineSegments } from "three";
import { cpNear, newtons, toGrid, toWorld, type FlowDir, type FlowResult, type Grid, type Vec3 } from "../analysis/airflow";
import type { AirflowDone, AirflowJob } from "../analysis/airflowWorker";
import { heat } from "../analysis/fea";
import type { BodyMesh } from "../kernel/protocol";
import type { AppContext, Tool } from "./tool";
import { tr } from "../i18n";
import { resultCard } from "../ui/resultCard";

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

/** The world axis a grid axis lies along, as a word (+X, −Z…). */
function axisWord(g: Grid, row: number): string {
  const r = g.frame[row];
  const k = r.findIndex((v) => v !== 0);
  return `${r[k] < 0 ? "−" : "+"}${"XYZ"[k]}`;
}

export class AirflowTool implements Tool {
  readonly id = "airflow";
  private dir: FlowDir = "+x";
  private speed = 10;
  private cells = "24";
  private worker: Worker | null = null;
  private progress: number | null = null;
  private done: AirflowDone | null = null;
  private showLines = true;
  private showPressure = true;
  private lines: LineSegments | null = null;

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

  private show(): void {
    const d = this.done;
    const items: import("../ui/ui").PanelItem[] = [
      { type: "choice", label: "The air blows", list: true, options: DIRS, value: this.dir, onChange: (v) => ((this.dir = v as FlowDir), this.show()) },
      { type: "number", label: "Air speed (m/s)", value: this.speed, kind: "number", min: 0.1, onInput: (v) => ((this.speed = v), this.done && this.show()) },
      { type: "choice", label: "Grid", options: GRIDS, value: this.cells, onChange: (v) => ((this.cells = v), this.show()) },
      { type: "button", label: this.progress !== null ? `${tr("Working out the flow…")} ${Math.round(this.progress * 100)}%` : d ? "Blow again" : "Blow", icon: "play", primary: true, onClick: () => this.solve() },
    ];
    if (d) {
      items.push(
        { type: "toggle", label: "Pressure on the bodies", value: this.showPressure, onChange: (v) => ((this.showPressure = v), this.draw()) },
        { type: "toggle", label: "Lines the air follows", value: this.showLines, onChange: (v) => ((this.showLines = v), this.draw()) },
        { type: "button", label: "Clear the result", icon: "trash", onClick: () => ((this.done = null), this.clear(), this.card(null), this.show()) },
      );
      const r = d.result;
      const areaMm2 = r.area * d.grid.h * d.grid.h;
      const f = (c: number) => newtons(c, this.speed, areaMm2);
      const n = (v: number) => (Math.abs(v) < 1e-9 ? "0" : Math.abs(v) < 0.01 ? v.toExponential(2) : v.toFixed(3));
      const lines = [
        `${tr("Drag coefficient")} Cd ${r.coeff[0].toFixed(2)} · ${tr("drag")} ${n(f(r.coeff[0]))} N ${tr("at a speed of")} ${this.speed} m/s`,
        `${tr("Across")} ${axisWord(d.grid, 1)}: C ${r.coeff[1].toFixed(2)} (${n(f(r.coeff[1]))} N) · ${axisWord(d.grid, 2)}: C ${r.coeff[2].toFixed(2)} (${n(f(r.coeff[2]))} N)`,
        `${tr("Frontal area")} ${(areaMm2 / 100).toFixed(1)} cm² · ${tr("grid")} ${d.grid.dims.join("×")} (${d.grid.h.toFixed(2)} mm) · Re ≈ ${Math.round(r.re)}`,
        `${tr("Pressure: blue pulls → red pushes")} · ${tr("an estimate: a coarse grid and a low Reynolds number - good for comparing shapes")}`,
      ];
      this.card(lines);
    } else this.card(null);
    this.app.ui.showPanel({ title: "Airflow", beta: true, items, onDone: () => this.app.setTool(null) });
  }

  private solve(): void {
    const ms = this.meshes();
    if (!ms.length) return this.app.ui.toast("The bodies are not there", "error");
    if (ms.some((b) => b.openEdges?.length)) return this.app.ui.toast("A body is not closed: each has to be a solid", "error");
    const job: AirflowJob = { meshes: ms.map((b) => ({ positions: Float32Array.from(b.positions), indices: Uint32Array.from(b.indices) })), dir: this.dir, n: Number(this.cells) };
    this.worker?.terminate();
    const w = new Worker(new URL("../analysis/airflowWorker.ts", import.meta.url), { type: "module" });
    this.worker = w;
    this.progress = 0;
    this.show();
    w.onmessage = (e: MessageEvent<{ progress?: number; done?: AirflowDone; error?: string }>) => {
      if (this.worker !== w) return;
      if (e.data.progress !== undefined) {
        this.progress = e.data.progress;
        this.show();
        return;
      }
      w.terminate();
      this.worker = null;
      this.progress = null;
      if (e.data.error) this.app.ui.toast(`${tr("Could not work out the flow")}: ${tr(e.data.error)}`, "error");
      if (e.data.done) {
        this.done = e.data.done;
        this.draw();
      }
      this.show();
    };
    w.onerror = () => {
      this.worker = null;
      this.progress = null;
      this.app.ui.toast("The airflow stopped (too fine a grid?)", "error");
      this.show();
    };
    w.postMessage(job, job.meshes.flatMap((m) => [m.positions.buffer, m.indices.buffer]));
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
    this.app.view.setResultMesh(null);
    this.app.view.setGhost(false);
    this.app.view.requestRender?.();
  }

  /** The bodies coloured by the pressure next to them; the lines the air follows, coloured by its speed. */
  private draw(): void {
    this.clear();
    const d = this.done;
    if (!d) return;
    const r: FlowResult = d.result;
    if (this.showPressure) {
      const ms = this.meshes();
      const total = ms.reduce((s, b) => s + b.positions.length, 0);
      const positions = new Float32Array(total);
      const colors = new Float32Array(total);
      const indices: number[] = [];
      // The grid's axes in world terms, to turn each normal into it.
      let at = 0;
      for (const b of ms) {
        const base = at / 3;
        positions.set(b.positions, at);
        for (let i = 0; i < b.positions.length; i += 3) {
          const p: Vec3 = [b.positions[i], b.positions[i + 1], b.positions[i + 2]];
          const nw: Vec3 = [b.normals[i], b.normals[i + 1], b.normals[i + 2]];
          const g0 = toGrid(d.grid, [0, 0, 0]);
          const g1 = toGrid(d.grid, nw);
          const ng: Vec3 = [(g1[0] - g0[0]) * d.grid.h, (g1[1] - g0[1]) * d.grid.h, (g1[2] - g0[2]) * d.grid.h];
          const cp = cpNear(r, toGrid(d.grid, p), ng);
          // −1.5 (pulling) blue … +1 (pushing, where the air stops) red.
          colors.set(heat((cp + 1.5) / 2.5), at + i);
        }
        for (const k of b.indices) indices.push(base + k);
        at += b.positions.length;
      }
      this.app.view.setGhost(true);
      this.app.view.setResultMesh({ positions, indices, colors });
    }
    if (this.showLines && d.lines.length) {
      const pos: number[] = [];
      const col: number[] = [];
      for (const l of d.lines)
        for (let k = 0; k + 1 < l.pts.length; k++) {
          for (const j of [k, k + 1]) {
            pos.push(...toWorld(d.grid, l.pts[j]));
            // Slow blue → free stream green → fast red.
            col.push(...heat(Math.min(1, l.speed[j] / 1.6)));
          }
        }
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
      g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
      this.lines = new LineSegments(g, new LineBasicMaterial({ vertexColors: true, depthTest: true }));
      this.lines.renderOrder = 6;
      this.lines.name = "airflow-lines";
      this.app.view.overlay.add(this.lines);
    }
    this.app.view.requestRender?.();
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.worker?.terminate();
    this.worker = null;
    this.clear();
    this.card(null);
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}
