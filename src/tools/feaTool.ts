// Stress Analysis (linear, static): pick the faces held fixed and the faces a force acts on, the material and the
// force; the body is filled with small bricks and solved (fea.ts, in a worker). The result coloured on the body
// (von Mises stress or how far it moves), bent as it would be (exaggerated), with the safety factor against yield.

import { cellNear, displacementAt, heat, MATERIALS, type FeaInput, type FeaResult, type Vec3 } from "../analysis/fea";
import type { BodyMesh } from "../kernel/protocol";
import type { ToolPointer } from "../view/input";
import type { AppContext, Sel, Tool } from "./tool";

type Dir = "in" | "out" | "+x" | "-x" | "+y" | "-y" | "+z" | "-z";

const DIRS: { id: Dir; label: string }[] = [
  { id: "in", label: "Into the face (push)" },
  { id: "out", label: "Out of the face (pull)" },
  { id: "-z", label: "Down (−Z)" },
  { id: "+z", label: "Up (+Z)" },
  { id: "+x", label: "+X" },
  { id: "-x", label: "−X" },
  { id: "+y", label: "+Y" },
  { id: "-y", label: "−Y" },
];

const MESHES = [
  { id: "4000", label: "Coarse (quick)" },
  { id: "12000", label: "Normal" },
  { id: "30000", label: "Fine (slower)" },
];

/** The triangles of some faces of a body's mesh (9 numbers each), their area and area-weighted normal per face. */
export function faceTris(b: Pick<BodyMesh, "positions" | "indices" | "faceGroups">, faces: number[]): { tris: number[]; area: number; normal: Vec3 }[] {
  return faces.map((face) => {
    const tris: number[] = [];
    let area = 0;
    const n: Vec3 = [0, 0, 0];
    for (const g of b.faceGroups) {
      if (g.face !== face) continue;
      for (let t = g.start; t < g.start + g.count; t += 3) {
        const v = [b.indices[t], b.indices[t + 1], b.indices[t + 2]].map((i) => [b.positions[i * 3], b.positions[i * 3 + 1], b.positions[i * 3 + 2]]);
        tris.push(...v[0], ...v[1], ...v[2]);
        const e1 = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]];
        const e2 = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]];
        const c: Vec3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        area += Math.hypot(...c) / 2;
        for (let k = 0; k < 3; k++) n[k] += c[k] / 2;
      }
    }
    const l = Math.hypot(...n) || 1;
    return { tris, area, normal: [n[0] / l, n[1] / l, n[2] / l] };
  });
}

/** The loads: the force shared over the faces by area, each in its direction. */
export function loadsOf(b: Pick<BodyMesh, "positions" | "indices" | "faceGroups">, faces: number[], force: number, dir: Dir): FeaInput["loads"] {
  const parts = faceTris(b, faces);
  const total = parts.reduce((s, p) => s + p.area, 0) || 1;
  const axis = (d: Dir): Vec3 => {
    const s = d[0] === "-" ? -1 : 1;
    return d[1] === "x" ? [s, 0, 0] : d[1] === "y" ? [0, s, 0] : [0, 0, s];
  };
  return parts.map((p) => {
    const d: Vec3 = dir === "in" ? [-p.normal[0], -p.normal[1], -p.normal[2]] : dir === "out" ? p.normal : axis(dir);
    const share = (force * p.area) / total;
    return { tris: p.tris, force: [d[0] * share, d[1] * share, d[2] * share] };
  });
}

export class FeaTool implements Tool {
  readonly id = "fea";
  private fixed: number[] = [];
  private loaded: number[] = [];
  private picking: "fixed" | "loaded" = "fixed";
  private material = MATERIALS[0].name;
  private force = 100;
  private dir: Dir = "-z";
  private cells = "12000";
  private result: FeaResult | null = null;
  private showing: "stress" | "displacement" = "stress";
  private exaggerate = 1;
  private worker: Worker | null = null;
  private progress: number | null = null;

  constructor(
    private app: AppContext,
    private body: string,
  ) {}

  private mesh(): BodyMesh | undefined {
    return this.app.view.bodyList.find((b) => b.id === this.body);
  }

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Stress Analysis", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.show();
  }

  tap(p: ToolPointer): void {
    const hit = this.app.view.pick(p.x, p.y, { edges: false, vertices: false, profiles: false, planes: false, axes: false });
    if (hit?.kind !== "face" || hit.body !== this.body) return this.app.ui.toast("Tap a face of the body being analysed");
    const list = this.picking === "fixed" ? this.fixed : this.loaded;
    const other = this.picking === "fixed" ? this.loaded : this.fixed;
    const i = list.indexOf(hit.face);
    if (i >= 0) list.splice(i, 1);
    else {
      list.push(hit.face);
      const j = other.indexOf(hit.face);
      if (j >= 0) other.splice(j, 1);
    }
    this.show();
  }

  private lightFaces(): void {
    const sels: Sel[] = [...this.fixed, ...this.loaded].map((face) => ({ kind: "face", body: this.body, face }));
    this.app.light(sels);
  }

  private show(): void {
    this.lightFaces();
    const r = this.result;
    const mat = MATERIALS.find((m) => m.name === this.material) ?? MATERIALS[0];
    const items: import("../ui/ui").PanelItem[] = [
      { type: "slot", label: "Fixed", value: this.fixed.length ? `${this.fixed.length} face${this.fixed.length > 1 ? "s" : ""}` : "Tap faces held still", active: this.picking === "fixed", filled: this.fixed.length > 0, onClick: () => ((this.picking = "fixed"), this.show()) },
      { type: "slot", label: "Force on", value: this.loaded.length ? `${this.loaded.length} face${this.loaded.length > 1 ? "s" : ""}` : "Tap faces pushed or pulled", active: this.picking === "loaded", filled: this.loaded.length > 0, onClick: () => ((this.picking = "loaded"), this.show()) },
      { type: "number", label: "Force (N)", value: this.force, kind: "number", min: 0, onInput: (v) => (this.force = v) },
      { type: "choice", label: "Direction", list: true, options: DIRS, value: this.dir, onChange: (v) => ((this.dir = v as Dir), this.show()) },
      { type: "choice", label: "Material", list: true, options: MATERIALS.map((m) => ({ id: m.name, label: `${m.name} · E ${m.E >= 10000 ? `${(m.E / 1000).toFixed(0)} GPa` : `${m.E} MPa`} · yield ${m.yield} MPa` })), value: this.material, onChange: (v) => ((this.material = v), this.show()) },
      { type: "choice", label: "Mesh", options: MESHES, value: this.cells, onChange: (v) => ((this.cells = v), this.show()) },
      { type: "button", label: this.progress !== null ? `Solving… ${Math.round(this.progress * 100)}%` : r ? "Solve again" : "Solve", icon: "play", primary: true, onClick: () => this.solve() },
    ];
    if (r) {
      items.push(
        { type: "choice", label: "Show", options: [{ id: "stress", label: "Stress" }, { id: "displacement", label: "Displacement" }], value: this.showing, onChange: (v) => ((this.showing = v as "stress"), this.draw(), this.show()) },
        { type: "slider", label: "Bend shown ×", value: this.exaggerate, min: 0, max: 5, step: 0.1, show: (v) => (v ? `×${v.toFixed(1)}` : "off"), onInput: (v) => ((this.exaggerate = v), this.draw()) },
        { type: "button", label: "Clear the result", icon: "trash", onClick: () => ((this.result = null), this.app.view.setResultMesh(null), this.app.view.setGhost(false), this.show()) },
      );
      const safe = r.safety;
      const lines = [
        `Von Mises stress: up to ${r.maxStress.toFixed(1)} MPa (${r.stress99.toFixed(1)} MPa without the sharpest corners)`,
        `Moves up to ${r.maxDisplacement < 0.01 ? r.maxDisplacement.toExponential(2) : r.maxDisplacement.toFixed(3)} mm`,
        `Safety factor ${Number.isFinite(safe) ? safe.toFixed(2) : "∞"} (yield ${mat.yield} MPa)${safe < 1 ? " - it yields!" : safe < 1.5 ? " - little margin" : ""}`,
        `${this.showing === "stress" ? `Blue 0 → red ${r.stress99.toFixed(1)} MPa` : `Blue 0 → red ${r.maxDisplacement.toPrecision(3)} mm`} · ${r.cells} bricks${r.converged ? "" : " · not fully converged"}${r.loose ? ` · ${r.loose} loose bricks left out` : ""}`,
      ];
      this.app.ui.setHint(lines.join("\n"));
    } else this.app.ui.setHint(this.picking === "fixed" ? "Tap the faces that are held still (bolted, clamped, standing on)." : "Tap the faces the force acts on, then set the force and Solve.");
    this.app.ui.showPanel({ title: "Stress Analysis", beta: true, items, onDone: () => this.app.setTool(null) });
  }

  private solve(): void {
    const b = this.mesh();
    if (!b) return this.app.ui.toast("The body is not there", "error");
    if (!this.fixed.length) return this.app.ui.toast("Tap at least one face that is held fixed", "error");
    if (!this.loaded.length) return this.app.ui.toast("Tap at least one face the force acts on", "error");
    if (b.openEdges?.length) return this.app.ui.toast("The body is not closed: it has to be a solid", "error");
    const mat = MATERIALS.find((m) => m.name === this.material) ?? MATERIALS[0];
    const input: Omit<FeaInput, "progress"> = {
      positions: Array.from(b.positions),
      indices: Array.from(b.indices),
      fixed: faceTris(b, this.fixed).flatMap((p) => p.tris),
      loads: loadsOf(b, this.loaded, this.force, this.dir),
      material: mat,
      cells: Number(this.cells),
    };
    this.worker?.terminate();
    const w = new Worker(new URL("../analysis/feaWorker.ts", import.meta.url), { type: "module" });
    this.worker = w;
    this.progress = 0;
    this.show();
    w.onmessage = (e: MessageEvent<{ progress?: number; result?: FeaResult; error?: string }>) => {
      if (this.worker !== w) return;
      if (e.data.progress !== undefined) {
        this.progress = e.data.progress;
        this.show();
        return;
      }
      w.terminate();
      this.worker = null;
      this.progress = null;
      if (e.data.error) this.app.ui.toast(`Could not solve: ${e.data.error}`, "error");
      if (e.data.result) {
        this.result = e.data.result;
        this.draw();
      }
      this.show();
    };
    w.onerror = () => {
      this.worker = null;
      this.progress = null;
      this.app.ui.toast("The analysis stopped (too big a mesh?)", "error");
      this.show();
    };
    w.postMessage(input);
  }

  /** The body's surface coloured by the result, and bent (exaggerated so it shows). */
  private draw(): void {
    const r = this.result;
    const b = this.mesh();
    if (!r || !b) return;
    const pos = b.positions;
    const n = pos.length / 3;
    const out = new Float32Array(pos.length);
    const colors = new Float32Array(pos.length);
    let size = 0;
    for (let k = 0; k < 3; k++) size = Math.max(size, r.dims[k] * r.h[k]);
    // The largest movement drawn as a tenth of the body (× the slider), however small it really is.
    const k = r.maxDisplacement > 0 ? ((size * 0.1) / r.maxDisplacement) * this.exaggerate : 0;
    const top = this.showing === "stress" ? r.stress99 || 1 : r.maxDisplacement || 1;
    for (let i = 0; i < n; i++) {
      const p: Vec3 = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      const u = displacementAt(r, p);
      for (let c = 0; c < 3; c++) out[i * 3 + c] = p[c] + u[c] * k;
      let v = 0;
      if (this.showing === "stress") {
        const cell = cellNear(r, p);
        v = cell >= 0 ? r.vm[cell] : 0;
      } else v = Math.hypot(...u);
      const col = heat(v / top);
      colors.set(col, i * 3);
    }
    this.app.view.setGhost(true);
    this.app.view.setResultMesh({ positions: out, indices: b.indices, colors });
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.worker?.terminate();
    this.worker = null;
    this.app.light(null);
    this.app.view.setResultMesh(null);
    this.app.view.setGhost(false);
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}
