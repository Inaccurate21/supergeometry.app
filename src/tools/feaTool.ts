// Stress Analysis (linear, static): pick the faces held fixed and the faces a force acts on, the material and the
// force; the body is filled with small bricks and solved (fea.ts, in a worker). The result coloured on the body
// (von Mises stress or how far it moves), bent as it would be (exaggerated), with the safety factor against yield.

import { cellNear, displacementAt, heat, type FeaInput, type FeaResult, type Vec3 } from "../analysis/fea";
import type { BodyMesh } from "../kernel/protocol";
import type { ToolPointer } from "../view/input";
import type { AppContext, Sel, Tool } from "./tool";
import { overTime, parseProfile, type OverTime } from "./feaTime";
import { pickFile } from "../io/insert";
import { tr } from "../i18n";
import { resultCard } from "../ui/resultCard";
import { explain, guideCard, workCard, workPart } from "../ui/workCard";
import { materialOf } from "../bim/materials";
import { allStuff, stuffGroups, type Stuff } from "../strength/stuff";
import { Presser, type Push } from "../strength/pressing";
import { refined, type FineMesh } from "../strength/refine";
import { HELD_NOW, PUSHED_NOW, STRESS_WORDS } from "../strength/meanings";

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

/** The body's face of each triangle of its mesh. */
export function faceOfTris(b: Pick<BodyMesh, "indices" | "faceGroups">): Int32Array {
  const out = new Int32Array(b.indices.length / 3).fill(-1);
  for (const g of b.faceGroups) out.fill(g.face, g.start / 3, (g.start + g.count) / 3);
  return out;
}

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

/** A result with every load `k` times as large (it is linear). */
function timesResult(r: FeaResult, k: number): FeaResult {
  if (k === 1) return r;
  return {
    ...r, u: r.u.map((x) => x * k), vm: r.vm.map((x) => x * k), work: r.work * k * k,
    maxStress: r.maxStress * k, stress99: r.stress99 * k, maxDisplacement: r.maxDisplacement * k, safety: r.safety / k,
    ...(r.shell ? { shell: { ...r.shell, vertexU: r.shell.vertexU.map((x) => x * k), vertexVm: r.shell.vertexVm.map((x) => x * k) } } : {}),
  };
}

export class FeaTool implements Tool {
  readonly id = "fea";
  /** The body that presses, when the load is from one; the body drawn finer then (it bends between its corners too). */
  private presser: Presser;
  private pressed: string[] = [];
  private fine: FineMesh | null = null;
  /** The force the result shown is for (N). */
  private solvedFor = 0;
  private fixed: number[] = [];
  private loaded: number[] = [];
  private picking: "fixed" | "loaded" | "presser" | "spot" = "fixed";
  private material = "steel-s235";
  private force = 100;
  private dir: Dir = "-z";
  private cells = "12000";
  private result: FeaResult | null = null;
  private showing: "stress" | "displacement" = "stress";
  private exaggerate = 1;
  private worker: Worker | null = null;
  private progress: number | null = null;
  /** How much of the load is shown (the animation runs it 0 → 1 → 0). */
  private phase = 1;
  private anim: number | null = null;
  private cache: { r: FeaResult; showing: string; u: Float32Array; v: Float32Array; k: number; top: number } | null = null;

  constructor(
    private app: AppContext,
    private body: string,
  ) {
    this.presser = new Presser(app, () => (this.letGo(), this.show()));
    // (A body given a material: worked out in it.)
    const own = materialOf(app.store.doc, body);
    if (own && this.choices.some((s) => s.id === own.id)) this.material = own.id;
  }

  private get choices(): Stuff[] {
    return allStuff(this.app.store.doc, false);
  }

  private get stuff(): Stuff {
    const all = this.choices;
    return all.find((s) => s.id === this.material) ?? all[0];
  }

  /** What its limit is called: where it stays bent, or where it breaks. */
  private static limit(m: Stuff): string {
    return tr(m.brittle || m.wood ? "breaks at" : "yield");
  }

  private mesh(): BodyMesh | undefined {
    return this.app.view.bodyList.find((b) => b.id === this.body);
  }

  /** What is drawn: the body's own mesh, or the finer one. */
  private drawn(): { positions: ArrayLike<number>; indices: ArrayLike<number> } | undefined {
    return this.fine ?? this.mesh();
  }

  /** The pressing body changed: the answer is another one's. */
  private letGo(): void {
    this.stopAnimation();
    this.worker?.terminate();
    this.worker = null;
    this.progress = null;
    workCard("fea", null);
    this.result = null;
    this.presser.forget();
    this.app.view.setResultMesh(null);
    this.app.view.setGhost(false);
  }

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Stress Analysis", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.show();
  }

  tap(p: ToolPointer): void {
    const hit = this.app.view.pick(p.x, p.y, { edges: false, vertices: false, profiles: false, planes: false, axes: false, through: this.presser.on && this.picking !== "presser" ? (this.presser.body ?? undefined) : undefined });
    if (hit?.kind === "face" && this.presser.on) {
      const other = hit.body !== this.body;
      if (this.picking === "presser" || (this.picking === "fixed" && this.fixed.length && other && !this.presser.body)) {
        if (!other) return Presser.toast(this.app, "same");
        this.letGo();
        this.presser.pick(hit.body);
        this.picking = this.fixed.length ? "spot" : "fixed";
        return this.show();
      }
      if (this.picking === "spot") {
        if (other) return Presser.toast(this.app, "part");
        this.letGo();
        this.presser.at(hit.point);
        return this.show();
      }
    }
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
    const on = this.presser.on;
    this.presser.suggest(this.body);
    if (on ? this.picking === "loaded" : this.picking === "presser" || this.picking === "spot") this.picking = this.fixed.length ? (on ? "presser" : "loaded") : "fixed";
    this.lightFaces();
    const r = this.result;
    if (!on) this.presser.hide();
    else if (this.anim === null) this.presser.show(this.body, r ? this.larger() : 0);
    const mat = this.stuff;
    const all = this.choices;
    const busy = this.progress !== null;
    const words = () => explain("Stress Analysis", STRESS_WORDS);
    const items: import("../ui/ui").PanelItem[] = [
      { type: "slot", label: "Held fixed", value: this.fixed.length ? `${this.fixed.length} face${this.fixed.length > 1 ? "s" : ""}` : "Tap faces held still", active: this.picking === "fixed", filled: this.fixed.length > 0, onClick: () => ((this.picking = "fixed"), this.show()) },
      this.presser.source(),
      ...(on ? this.presser.items(this.picking, (s) => ((this.picking = s), this.show())) : ([
      { type: "slot", label: "Force on", value: this.loaded.length ? `${this.loaded.length} face${this.loaded.length > 1 ? "s" : ""}` : "Tap faces pushed or pulled", active: this.picking === "loaded", filled: this.loaded.length > 0, onClick: () => ((this.picking = "loaded"), this.show()) },
      { type: "number", label: "Force (N)", value: this.force, kind: "number", min: 0, onInput: (v) => (this.force = v) },
      { type: "choice", label: "Direction", list: true, options: DIRS, value: this.dir, onChange: (v) => ((this.dir = v as Dir), this.show()) }] as import("../ui/ui").PanelItem[])),
      { type: "choice", label: "Kind", list: true, options: stuffGroups(all).map((id) => ({ id, label: id })), value: mat.group, onChange: (id) => id !== mat.group && ((this.material = all.find((m) => m.group === id)!.id), this.show()) },
      { type: "choice", label: "Material", list: true, options: all.filter((m) => m.group === mat.group).map((m) => ({ id: m.id, label: `${tr(m.name)} · E ${m.young >= 1000 ? `${+(m.young / 1000).toPrecision(3)} GPa` : `${+m.young.toPrecision(3)} MPa`} · ${FeaTool.limit(m)} ${+m.along.toPrecision(3)} MPa` })), value: mat.id, onChange: (v) => ((this.material = v), this.show()) },
      { type: "choice", label: "Mesh", options: MESHES, value: this.cells, onChange: (v) => ((this.cells = v), this.show()) },
      { type: "button", label: busy ? "Stop" : r ? "Solve again" : "Solve", icon: busy ? "close" : "play", primary: true, onClick: () => (busy ? this.stopWork() : this.solve()) },
    ];
    if (r) {
      items.push(
        { type: "choice", label: "Show", options: [{ id: "stress", label: "Stress" }, { id: "displacement", label: "Displacement" }], value: this.showing, onChange: (v) => ((this.showing = v as "stress"), this.draw(), this.show()) },
        { type: "slider", label: "Bend shown ×", value: this.exaggerate, min: 0, max: 5, step: 0.1, show: (v) => (v ? `×${v.toFixed(1)}` : "off"), onInput: (v) => ((this.exaggerate = v), this.draw(), this.presser.on && this.presser.show(this.body, this.larger())) },
        { type: "button", label: this.anim !== null ? "Stop the animation" : "Animate the load", icon: "play", onClick: () => this.toggleAnimation() },
        // The force changing over time: the stress at every moment, from this one solve (it is linear).
        { type: "button", label: "Load over time…", icon: "play", onClick: () => void this.loadOverTime() },
        { type: "button", label: "Clear the result", icon: "trash", onClick: () => (this.stopAnimation(), (this.result = null), this.app.view.setResultMesh(null), this.app.view.setGhost(false), this.show()) },
      );
      const safe = r.safety;
      // (Each line put together from pieces translated on their own: the numbers in them change.)
      const lines = [
        `${tr("Von Mises stress: up to")} ${r.maxStress.toFixed(1)} MPa (${r.stress99.toFixed(1)} MPa ${tr("without the sharpest corners")})`,
        `${tr("Moves up to")} ${r.maxDisplacement < 0.01 ? r.maxDisplacement.toExponential(2) : r.maxDisplacement.toFixed(3)} mm`,
        `${tr("Safety factor")} ${Number.isFinite(safe) ? safe.toFixed(2) : "∞"} (${FeaTool.limit(mat)} ${+mat.along.toPrecision(3)} MPa)${safe < 1 ? ` - ${tr(mat.brittle || mat.wood ? "it breaks!" : "it yields!")}` : safe < 1.5 ? ` - ${tr("little margin")}` : ""}`,
        `${this.showing === "stress" ? `${tr("Blue 0 → red")} ${r.stress99.toFixed(1)} MPa` : `${tr("Blue 0 → red")} ${r.maxDisplacement.toPrecision(3)} mm`} · ${r.shell ? `${tr("thin walls as shells")} ${r.shell.thickness.toFixed(2)} mm, ${r.shell.triangles} ${tr("triangles")}${r.shell.bricks ? ` + ${r.shell.bricks} ${tr("bricks")}` : ""}` : `${r.cells} ${tr("bricks")}`}${r.converged ? "" : ` · ${tr("not fully converged")}`}${r.loose ? ` · ${r.loose} ${tr("loose bricks left out")}` : ""}`,
      ];
      this.app.ui.setHint(lines.join("\n"));
      lines.splice(3, 0, ...(on ? this.pressed.map((l) => tr(l)) : []));
      // (The hint line shows only warnings now: the numbers in a window of their own.)
      resultCard("fea", "Stress Analysis", lines);
    } else {
      resultCard("fea", "Stress Analysis", null);
      this.app.ui.setHint(on && this.fixed.length ? (this.presser.missing(this.body) ?? "") : this.picking === "fixed" ? "Tap the faces that are held still (bolted, clamped, standing on)." : "Tap the faces the force acts on, then set the force and Solve.");
    }
    items.push({ type: "button", label: "What the words mean", icon: "hint", onClick: words });
    const press = on && (this.picking === "presser" || this.picking === "spot") ? Presser.now[this.picking] : null;
    const missing = on ? this.presser.missing(this.body) : null;
    const next = busy || r || (this.fixed.length && (on ? !missing : this.loaded.length)) ? null : press ? { name: press.name, text: this.presser.body && missing ? missing : press.text, more: words } : on && this.fixed.length ? { name: "Held fixed", text: missing ?? "", more: words } : this.picking === "fixed" ? { name: "Held fixed", text: this.fixed.length ? "More faces that are held, or Force on and then the face it acts on." : HELD_NOW, more: words } : { name: "Force on", text: this.fixed.length ? PUSHED_NOW : "Tap the face the force acts on. Then Held fixed, and the faces that can not move.", more: words };
    guideCard("fea", next);
    this.app.ui.showPanel({ title: "Stress Analysis", beta: true, items, onDone: () => this.app.setTool(null) });
  }

  /** A profile of the force over time (typed, or a CSV file): the stress and the safety factor at every moment, charted. */
  private async loadOverTime(): Promise<void> {
    const r = this.result;
    if (!r) return;
    const mat = this.stuff;
    const force = +this.solvedFor.toPrecision(4);
    const got = await this.app.ui.dialog(
      "Load over time",
      [
        { key: "p", label: "Seconds : newtons, …", value: `0:0, 1:${force}, 2:${Math.round(force * 1.5)}, 3:${force}, 4:0` },
        { key: "file", label: "From a file instead (CSV: seconds, newtons)", value: "", check: true },
      ],
      `Solved at ${force} N: stress goes up and down with the force, so the same result gives it at every moment.`,
    );
    if (!got) return;
    let text = got.p;
    if (got.file === "1") {
      const f = await pickFile(".csv,.txt,.tsv,text/csv,text/plain");
      if (!f) return;
      text = await f.text();
    }
    const o = overTime(parseProfile(text), this.solvedFor, r.maxStress, mat.along);
    if (!o || o.points.length < 2) return this.app.ui.toast("No profile in that: two moments at least (seconds and newtons)", "error");
    loadChart(o, mat.along);
  }

  private solve(): void {
    const b = this.mesh();
    if (!b) return this.app.ui.toast("The body is not there", "error");
    if (!this.fixed.length) return this.app.ui.toast("Tap at least one face that is held fixed", "error");
    const missing = this.presser.on ? this.presser.missing(this.body) : null;
    if (missing) return this.app.ui.toast(missing, "error");
    const push: Push | null = this.presser.on ? this.presser.push(this.body) : null;
    if (!push && !this.loaded.length) return this.app.ui.toast("Tap at least one face the force acts on", "error");
    if (b.openEdges?.length) return this.app.ui.toast("The body is not closed: it has to be a solid", "error");
    const mat = this.stuff;
    const input: Omit<FeaInput, "progress"> = {
      positions: Array.from(b.positions),
      indices: Array.from(b.indices),
      fixed: faceTris(b, this.fixed).flatMap((p) => p.tris),
      loads: push?.loads ?? loadsOf(b, this.loaded, this.force, this.dir),
      material: { name: mat.name, E: mat.young, nu: mat.nu, yield: mat.along },
      cells: Number(this.cells),
      faces: faceOfTris(b),
    };
    const fine = push ? refined(b, this.app.view.sizeOf(this.body) / 45) : null;
    if (fine) input.points = fine.positions;
    const force = this.force;
    this.worker?.terminate();
    const w = new Worker(new URL("../analysis/feaWorker.ts", import.meta.url), { type: "module" });
    this.worker = w;
    this.progress = 0;
    workCard("fea", null);
    this.show();
    workCard("fea", { says: "Working it out…", stop: () => this.stopWork() });
    w.onmessage = (e: MessageEvent<{ progress?: number; result?: FeaResult; error?: string }>) => {
      if (this.worker !== w) return;
      if (e.data.progress !== undefined) {
        // (In the card over the line only: the window drawn again would shut the list being picked from.)
        this.progress = e.data.progress;
        return workPart("fea", e.data.progress);
      }
      w.terminate();
      workCard("fea", null);
      this.worker = null;
      this.progress = null;
      if (e.data.error) this.app.ui.toast(`Could not solve: ${e.data.error}`, "error");
      if (e.data.result) {
        this.stopAnimation();
        this.result = e.data.result;
        this.solvedFor = force;
        this.fine = fine;
        this.pressed = [];
        if (push) {
          const p = this.presser.pressed(push, this.result.work);
          this.result = timesResult(this.result, p.times);
          this.solvedFor = p.force;
          this.pressed = p.lines;
        }
        this.draw();
      }
      this.show();
    };
    w.onerror = () => {
      workCard("fea", null);
      this.worker = null;
      this.progress = null;
      this.app.ui.toast("The analysis stopped (too big a mesh?)", "error");
      this.show();
    };
    w.postMessage(input);
  }

  private stopWork(): void {
    this.worker?.terminate();
    this.worker = null;
    this.progress = null;
    workCard("fea", null);
    this.show();
  }

  /** Per corner of the body its displacement and the value shown (worked out once per result and choice). */
  private perCorner(): { u: Float32Array; v: Float32Array; k: number; top: number } | null {
    const r = this.result;
    const b = this.drawn();
    if (!r || !b) return null;
    if (this.cache && this.cache.r === r && this.cache.showing === this.showing) return this.cache;
    const pos = b.positions;
    const n = pos.length / 3;
    const u = new Float32Array(pos.length), v = new Float32Array(n);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) ((lo[c] = Math.min(lo[c], pos[i * 3 + c])), (hi[c] = Math.max(hi[c], pos[i * 3 + c])));
    const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    for (let i = 0; i < n; i++) {
      const p: Vec3 = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      const d: Vec3 = r.shell ? [r.shell.vertexU[i * 3], r.shell.vertexU[i * 3 + 1], r.shell.vertexU[i * 3 + 2]] : displacementAt(r, p);
      u.set(d, i * 3);
      if (this.showing === "stress") {
        if (r.shell) v[i] = r.shell.vertexVm[i];
        else {
          const cell = cellNear(r, p);
          v[i] = cell >= 0 ? r.vm[cell] : 0;
        }
      } else v[i] = Math.hypot(...d);
    }
    // The largest movement drawn as a tenth of the body (× the slider), however small it really is.
    const k = r.maxDisplacement > 0 ? (size * 0.1) / r.maxDisplacement : 0;
    const top = this.showing === "stress" ? r.stress99 || 1 : r.maxDisplacement || 1;
    this.cache = { r, showing: this.showing, u, v, k, top };
    return this.cache;
  }

  /** The body's surface coloured by the result, and bent (exaggerated so it shows); `phase`: how much of the load. */
  private draw(): void {
    const c = this.perCorner();
    const b = this.drawn();
    if (!c || !b) return;
    const pos = b.positions;
    const n = pos.length / 3;
    const out = new Float32Array(pos.length);
    const colors = new Float32Array(pos.length);
    const k = c.k * this.exaggerate * this.phase;
    for (let i = 0; i < n; i++) {
      for (let q = 0; q < 3; q++) out[i * 3 + q] = pos[i * 3 + q] + c.u[i * 3 + q] * k;
      colors.set(heat((c.v[i] * this.phase) / c.top), i * 3);
    }
    this.app.view.setGhost(true);
    this.app.view.setResultMesh({ positions: out, indices: b.indices, colors });
  }

  /** How many times larger the bend is drawn. */
  private larger(): number {
    return (this.perCorner()?.k ?? 0) * this.exaggerate;
  }

  /** The load put on and taken off, over and over (the body bending and its colours with it). */
  private toggleAnimation(): void {
    if (this.anim !== null) {
      cancelAnimationFrame(this.anim);
      this.anim = null;
      this.phase = 1;
      this.draw();
      return this.show();
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const t = ((now - t0) / 2400) % 1;
      if (this.presser.on) {
        const m = this.presser.moment(t, this.body);
        this.phase = m.share;
        this.presser.show(this.body, this.larger(), m.share, m.off);
      } else this.phase = (1 - Math.cos(t * 2 * Math.PI)) / 2;
      this.draw();
      this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
    this.show();
  }

  private stopAnimation(): void {
    if (this.anim !== null) cancelAnimationFrame(this.anim);
    this.anim = null;
    this.phase = 1;
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.stopAnimation();
    this.worker?.terminate();
    this.worker = null;
    workCard("fea", null);
    guideCard("fea", null);
    this.app.light(null);
    this.presser.hide();
    this.app.view.setResultMesh(null);
    this.app.view.setGhost(false);
    resultCard("fea", "Stress Analysis", null);
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}

/** The chart of the greatest stress over the profile, with the yield line - in a window of its own. */
function loadChart(o: OverTime, yieldMPa: number): void {
  document.querySelector(".fea-time-back")?.remove();
  const back = document.createElement("div");
  back.className = "bar-cfg-back fea-time-back";
  back.addEventListener("pointerdown", (e) => e.target === back && back.remove());
  const panel = document.createElement("div");
  panel.className = "radial-pick radial-look fea-time";
  back.append(panel);
  const head = document.createElement("div");
  head.className = "radial-pick-head";
  const title = document.createElement("div");
  title.className = "radial-look-title";
  title.textContent = tr("Greatest stress over time");
  const done = document.createElement("button");
  done.className = "text-btn primary";
  done.textContent = tr("Done");
  done.addEventListener("click", () => back.remove());
  head.append(title, done);
  const W = 520;
  const H = 240;
  const L = 48;
  const R = 12;
  const T = 24;
  const B = 30;
  const t0 = o.points[0].t;
  const t1 = o.points[o.points.length - 1].t;
  // Round steps up the side (1, 2, 2.5 or 5 × a power of ten), the top a whole number of them.
  const want = (Math.max(o.peak.stress, yieldMPa) * 1.08 || 1) / 4;
  const mag = 10 ** Math.floor(Math.log10(want));
  const step = ([1, 2, 2.5, 5, 10].find((k) => k * mag >= want) ?? 10) * mag;
  const steps = Math.ceil((Math.max(o.peak.stress, yieldMPa) * 1.08 || 1) / step);
  const top = step * steps;
  const X = (t: number) => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R);
  const Y = (v: number) => T + (1 - v / top) * (H - T - B);
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "fea-time-svg");
  const add = (tag: string, attrs: Record<string, string | number>, text?: string) => {
    const e = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    if (text !== undefined) e.textContent = text;
    svg.append(e);
    return e;
  };
  // Recessive grid and axis labels: four steps up, the ends of time along.
  for (let i = 0; i <= steps; i++) {
    const v = step * i;
    add("line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: "fea-grid" });
    add("text", { x: L - 6, y: Y(v) + 4, "text-anchor": "end", class: "fea-axis" }, String(+v.toFixed(2)));
  }
  add("text", { x: L, y: H - 8, class: "fea-axis" }, `${+t0.toFixed(3)} s`);
  add("text", { x: W - R, y: H - 8, "text-anchor": "end", class: "fea-axis" }, `${+t1.toFixed(3)} s`);
  add("text", { x: L - 6, y: 11, "text-anchor": "end", class: "fea-axis" }, "MPa");
  // Yield: a dashed reference line, labelled in text ink.
  add("line", { x1: L, x2: W - R, y1: Y(yieldMPa), y2: Y(yieldMPa), class: "fea-yield" });
  add("text", { x: W - R - 4, y: Y(yieldMPa) - 5, "text-anchor": "end", class: "fea-label" }, `${tr("yield")} ${yieldMPa} MPa`);
  add("path", { d: o.points.map((p, i) => `${i ? "L" : "M"}${X(p.t).toFixed(1)},${Y(p.stress).toFixed(1)}`).join(""), class: "fea-line" });
  // The peak, marked and labelled.
  add("circle", { cx: X(o.peak.t), cy: Y(o.peak.stress), r: 4, class: "fea-peak" });
  // Hover: a crosshair and the value at that moment.
  const cross = add("line", { x1: 0, x2: 0, y1: T, y2: H - B, class: "fea-cross", visibility: "hidden" });
  const dot = add("circle", { cx: 0, cy: 0, r: 4, class: "fea-peak", visibility: "hidden" });
  const tip = document.createElement("div");
  tip.className = "fea-time-tip";
  svg.addEventListener("pointermove", (e) => {
    const box = svg.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W;
    const t = t0 + ((x - L) / (W - L - R)) * (t1 - t0);
    const near = o.points.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
    cross.setAttribute("x1", String(X(near.t)));
    cross.setAttribute("x2", String(X(near.t)));
    dot.setAttribute("cx", String(X(near.t)));
    dot.setAttribute("cy", String(Y(near.stress)));
    cross.setAttribute("visibility", "visible");
    dot.setAttribute("visibility", "visible");
    tip.textContent = `${+near.t.toFixed(3)} s · ${+near.force.toFixed(1)} N · ${near.stress.toFixed(1)} MPa · ${tr("safety")} ${Number.isFinite(near.safety) ? near.safety.toFixed(2) : "∞"}`;
  });
  svg.addEventListener("pointerleave", () => {
    cross.setAttribute("visibility", "hidden");
    dot.setAttribute("visibility", "hidden");
    tip.textContent = "";
  });
  const sum = document.createElement("div");
  sum.className = "radial-look-note";
  const safe = o.peak.safety;
  sum.textContent = `${tr("Peak")}: ${o.peak.stress.toFixed(1)} MPa ${tr("at")} ${+o.peak.t.toFixed(3)} s · ${tr("least safety factor")} ${Number.isFinite(safe) ? safe.toFixed(2) : "∞"}${o.overYield > 0 ? ` · ${tr("over yield for")} ${+o.overYield.toFixed(3)} s` : ""}`;
  // The numbers as a table too.
  const table = document.createElement("details");
  table.className = "fea-time-more";
  const sumEl = document.createElement("summary");
  sumEl.textContent = tr("As a table");
  const pre = document.createElement("pre");
  pre.className = "fea-time-table";
  pre.textContent = [`s\tN\tMPa\t${tr("safety")}`, ...o.points.map((p) => `${+p.t.toFixed(4)}\t${+p.force.toFixed(2)}\t${p.stress.toFixed(2)}\t${Number.isFinite(p.safety) ? p.safety.toFixed(2) : "∞"}`)].join("\n");
  table.append(sumEl, pre);
  panel.append(head, svg, tip, sum, table);
  document.body.append(back);
}
