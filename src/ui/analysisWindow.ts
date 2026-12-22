// More › Inspect › the analyses worked out on the solids (kernel/inspect.ts), each in a window over the model, what
// it found drawn on the model while the window is open:
// - Smallest Radius: each body's tightest hollow bend (a mill's corner can't be smaller than its cutter), the faces
//   tighter than the cutter painted red;
// - Edge Continuity: every edge coloured by how smoothly its faces meet (red a crease, yellow tangent, green
//   curvature-continuous);
// - Hole Stacks: holes in line through several bodies, their sizes, the axis drawn;
// - Symmetry: a body against its mirror image, what is off painted;
// - Check Geometry: what the kernel finds wrong in each body;
// - Iso Curves: lines along each face's own u and v;
// - Parameter Sweep: a variable stepped through values, the model's volume, mass and size at each.

import type { Feature, Vec3 } from "../doc/types";
import type { BodyMesh } from "../kernel/protocol";
import { bodiesOf, type AppContext } from "../tools/tool";
import { fmtLen } from "../units";
import { fmtVolume, massOf, materialOf } from "../bim/materials";
import { tr } from "../i18n";
import { el } from "./ui";
import { textField } from "./textField";
import { configDoc } from "../doc/configurations";
import { resolveDoc } from "../doc/params";
import { setUnits, setVariables } from "../units";

let win: HTMLElement | null = null;
let clearDrawn: (() => void) | null = null;

function close(): void {
  clearDrawn?.();
  clearDrawn = null;
  win?.remove();
  win = null;
}

function frame(app: AppContext, title: string, kind: string): HTMLElement {
  close();
  win = el("div", "sel-filter inspect-win analysis-win");
  win.dataset.kind = kind;
  const head = el("div", "sel-filter-head");
  head.append(el("span", "", title));
  const x = el("button", "sel-filter-btn", "×");
  x.title = tr("Close");
  x.addEventListener("click", close);
  head.append(x);
  win.append(head);
  document.body.append(win);
  clearDrawn = () => {
    app.view.setInspectLines(null);
    app.view.setResultMesh(null);
  };
  return win;
}

const row = (label: string, value: string) => {
  const r = el("div", "inspect-row");
  r.append(el("span", "inspect-label", label), el("span", "inspect-value", value));
  return r;
};
const note = (t: string) => el("div", "var-empty", t);
const nameOf = (app: AppContext, id: string) => app.store.doc.names?.[id] ?? tr(app.view.bodyList.find((b) => b.id === id)?.name ?? id);
const meshOf = (app: AppContext, id: string): BodyMesh | undefined => app.view.bodyList.find((b) => b.id === id);

/** Some faces of the bodies painted over the model, each its colour (r, g, b 0..1). */
function paintFaces(app: AppContext, faces: { body: string; face: number; color: [number, number, number] }[]): void {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (const f of faces) {
    const m = meshOf(app, f.body);
    const g = m?.faceGroups.find((x) => x.face === f.face);
    if (!m || !g) continue;
    const map = new Map<number, number>();
    for (let k = g.start; k < g.start + g.count; k++) {
      const v = m.indices[k];
      let at = map.get(v);
      if (at === undefined) {
        at = pos.length / 3;
        map.set(v, at);
        // (A hair out along its normal, over the body's own surface.)
        const nx = m.normals[3 * v], ny = m.normals[3 * v + 1], nz = m.normals[3 * v + 2];
        pos.push(m.positions[3 * v] + nx * 0.01, m.positions[3 * v + 1] + ny * 0.01, m.positions[3 * v + 2] + nz * 0.01);
        col.push(...f.color);
      }
      idx.push(at);
    }
  }
  app.view.setResultMesh(idx.length ? { positions: pos, indices: idx, colors: col } : null);
}

/** Runs of points as line segments, each run its colour. */
function drawLines(app: AppContext, runs: { points: Vec3[]; color: [number, number, number] }[]): void {
  const segs: number[] = [];
  const cols: number[] = [];
  for (const r of runs)
    for (let i = 1; i < r.points.length; i++) {
      segs.push(...r.points[i - 1], ...r.points[i]);
      cols.push(...r.color, ...r.color);
    }
  app.view.setInspectLines(segs.length ? new Float32Array(segs) : null, segs.length ? new Float32Array(cols) : undefined);
}

const RED: [number, number, number] = [0.93, 0.22, 0.2];
const YELLOW: [number, number, number] = [0.98, 0.78, 0.15];
const GREEN: [number, number, number] = [0.2, 0.75, 0.3];
const BLUE: [number, number, number] = [0.16, 0.48, 0.95];

/** A query on the solids, "Checking…" shown in host meanwhile; nothing if the window was closed or another opened. */
async function ask<T>(app: AppContext, host: HTMLElement, kind: string, args: unknown): Promise<T | null> {
  const mine = win;
  const wait = note(tr("Checking…"));
  host.append(wait);
  try {
    const r = await app.kernel.query<T>(app.store.doc.features as Feature[], kind, args);
    wait.remove();
    return win === mine ? r : null;
  } catch (e) {
    if (win === mine) wait.textContent = String((e as Error).message ?? e);
    return null;
  }
}

const numberField = (value: number, onChange: (v: number) => void) => {
  const f = textField("pop-input analysis-num");
  f.inputMode = "decimal";
  f.value = String(value);
  f.addEventListener("change", () => {
    const v = Number(f.value.replace(",", "."));
    if (Number.isFinite(v) && v > 0) onChange(v);
  });
  return f;
};

// ------------------------------------------------------------------ Smallest Radius

type FaceRadius = { body: string; face: number; concave: number | null; convex: number | null; kind: string };
let cutterR = 3;

export async function showRadii(app: AppContext): Promise<void> {
  const picked = bodiesOf(app.selection);
  const w = frame(app, tr("Smallest Radius"), "radii");
  const all = await ask<FaceRadius[]>(app, w, "radii", { bodies: picked.length ? picked : undefined });
  if (!all) return;
  const body = el("div", "analysis-body");
  const cutter = el("label", "inspect-row");
  cutter.append(el("span", "inspect-label", tr("Cutter radius")), numberField(cutterR, (v) => ((cutterR = v), draw())));
  w.append(cutter, body);
  const draw = () => {
    body.replaceChildren();
    const ids = [...new Set(all.map((r) => r.body))];
    const tight: FaceRadius[] = [];
    if (!ids.length) body.append(el("div", "inspect-ok", tr("No curved faces: nothing bends.")));
    for (const id of ids) {
      const mine = all.filter((r) => r.body === id);
      const hollow = mine.filter((r) => r.concave != null).sort((a, b) => a.concave! - b.concave!);
      const domed = mine.filter((r) => r.convex != null).sort((a, b) => a.convex! - b.convex!);
      const box = el("button", "inspect-body inspect-pair");
      box.append(el("div", "inspect-name", nameOf(app, id)));
      box.append(row(tr("Smallest hollow radius"), hollow.length ? fmtLen(hollow[0].concave!) : tr("none")));
      box.append(row(tr("Smallest domed radius"), domed.length ? fmtLen(domed[0].convex!) : tr("none")));
      const under = hollow.filter((r) => r.concave! < cutterR - 1e-9);
      tight.push(...under);
      box.append(row(tr("Tighter than the cutter"), String(under.length)));
      box.dataset.under = String(under.length);
      box.title = tr("Pick those faces");
      box.addEventListener("click", () => under.length && app.setSelection(under.map((r) => ({ kind: "face" as const, body: r.body, face: r.face }))));
      body.append(box);
    }
    paintFaces(app, [...all.filter((r) => r.concave != null && r.concave >= cutterR - 1e-9).map((r) => ({ body: r.body, face: r.face, color: GREEN })), ...tight.map((r) => ({ body: r.body, face: r.face, color: RED }))]);
    body.append(note(tr("Red: hollow and tighter than the cutter - it can't reach into that corner. Green: hollow, the cutter fits. Tap a body to pick its red faces.")));
  };
  draw();
}

// ------------------------------------------------------------------ Edge Continuity

type EC = { body: string; edge: number; kind: "G0" | "G1" | "G2"; angle: number; points: Vec3[] };

export async function showContinuity(app: AppContext): Promise<void> {
  const picked = bodiesOf(app.selection);
  const w = frame(app, tr("Edge Continuity"), "continuity");
  const all = await ask<EC[]>(app, w, "continuity", { bodies: picked.length ? picked : undefined });
  if (!all) return;
  const color = { G0: RED, G1: YELLOW, G2: GREEN } as const;
  drawLines(app, all.map((e) => ({ points: e.points, color: color[e.kind] })));
  const label = { G0: tr("Crease (G0)"), G1: tr("Tangent (G1)"), G2: tr("Smooth bend (G2)") };
  for (const k of ["G0", "G1", "G2"] as const) {
    const of = all.filter((e) => e.kind === k);
    const b = el("button", `inspect-body inspect-pair analysis-${k}`);
    const sw = el("span", "analysis-swatch");
    sw.style.background = `rgb(${color[k].map((c) => Math.round(c * 255)).join(",")})`;
    const name = el("div", "inspect-name");
    name.append(sw, label[k]);
    b.append(name, row(tr("Edges"), String(of.length)));
    b.dataset.count = String(of.length);
    b.title = tr("Pick those edges");
    b.addEventListener("click", () => of.length && app.setSelection(of.map((e) => ({ kind: "edge" as const, body: e.body, edge: e.edge }))));
    w.append(b);
  }
  w.append(note(tr("Red: the faces meet at an angle. Yellow: they meet without one, but the bend jumps (a flat face into a round). Green: the bend runs on across the edge.")));
}

// ------------------------------------------------------------------ Hole Stacks

type HS = { point: Vec3; dir: Vec3; holes: { body: string; faces: number[]; diameter: number; from: number; to: number }[]; mixed: boolean };

export async function showHoleStacks(app: AppContext): Promise<void> {
  const picked = bodiesOf(app.selection);
  const w = frame(app, tr("Hole Stacks"), "holes");
  const stacks = await ask<HS[]>(app, w, "holeStacks", { bodies: picked.length > 1 ? picked : undefined });
  if (!stacks) return;
  if (!stacks.length) {
    w.append(el("div", "inspect-ok", tr("No hole runs on through another body.")));
    return;
  }
  const axes = stacks.map((s) => {
    const a = s.holes[0].from - 2;
    const b = s.holes[s.holes.length - 1].to + 2;
    const at = (t: number): Vec3 => [s.point[0] + s.dir[0] * t, s.point[1] + s.dir[1] * t, s.point[2] + s.dir[2] * t];
    return { points: [at(a), at(b)], color: s.mixed ? RED : BLUE };
  });
  drawLines(app, axes);
  stacks.forEach((s, i) => {
    const b = el("button", "inspect-body inspect-pair analysis-stack");
    b.append(el("div", "inspect-name", `${tr("Stack")} ${i + 1}${s.mixed ? ` - ${tr("sizes differ")}` : ""}`));
    for (const h of s.holes) b.append(row(nameOf(app, h.body), `Ø${fmtLen(h.diameter)} · ${fmtLen(h.to - h.from)}`));
    b.dataset.mixed = String(s.mixed);
    b.title = tr("Pick the holes");
    b.addEventListener("click", () => app.setSelection(s.holes.flatMap((h) => h.faces.map((face) => ({ kind: "face" as const, body: h.body, face })))));
    w.append(b);
  });
  w.append(note(tr("Holes in line through more than one body: a bolt's way through the parts. Red: not all the same size. Tap one to pick its holes.")));
}

// ------------------------------------------------------------------ Symmetry

type Sym = { volume: number; at: number; axis: number; off: number; offMirror: number; symmetric: number; meshHere: { positions: number[]; indices: number[] } | null; meshThere: { positions: number[]; indices: number[] } | null };
let symAxis = 0;

export async function showSymmetry(app: AppContext): Promise<void> {
  const picked = bodiesOf(app.selection);
  const id = picked[0] ?? app.view.bodyList[0]?.id;
  const w = frame(app, tr("Symmetry Check"), "symmetry");
  if (!id) return void w.append(note(tr("No bodies")));
  const axes = el("div", "panel-buttons analysis-axes");
  const out = el("div", "analysis-body");
  w.append(el("div", "inspect-name", nameOf(app, id)), el("div", "var-empty", tr("Mirrored in the plane across its middle, square to:")), axes, out);
  const run = async () => {
    for (const b of axes.querySelectorAll("button")) b.classList.toggle("active", b.dataset.axis === String(symAxis));
    out.replaceChildren();
    const r = await ask<Sym>(app, out, "symmetry", { body: id, axis: symAxis });
    if (!r) return;
    const pct = (r.symmetric * 100).toFixed(r.symmetric > 0.999 && r.symmetric < 1 ? 3 : 1);
    out.append(row(tr("Symmetric"), `${pct}%`), row(tr("Only on this side"), fmtVolume(r.off)), row(tr("Only in the mirror image"), fmtVolume(r.offMirror)), row(tr("Plane at"), `${"XYZ"[r.axis]} = ${fmtLen(r.at)}`));
    out.dataset.symmetric = String(r.symmetric);
    if (r.off < 1e-6 && r.offMirror < 1e-6) out.append(el("div", "inspect-ok", tr("Symmetric: the mirror image is the same.")));
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    for (const [m, c] of [[r.meshHere, RED], [r.meshThere, BLUE]] as const) {
      if (!m) continue;
      const base = pos.length / 3;
      pos.push(...m.positions);
      for (let i = 0; i < m.positions.length / 3; i++) col.push(...c);
      idx.push(...m.indices.map((k) => k + base));
    }
    app.view.setResultMesh(idx.length ? { positions: pos, indices: idx, colors: col } : null);
    out.append(note(tr("Red: what the body has that its mirror image has not. Blue: what the mirror image has that the body has not.")));
  };
  for (const k of [0, 1, 2]) {
    const b = el("button", "text-btn", "XYZ"[k]);
    b.dataset.axis = String(k);
    b.addEventListener("click", () => ((symAxis = k), void run()));
    axes.append(b);
  }
  await run();
}

// ------------------------------------------------------------------ Check Geometry

type GC = { body: string; valid: boolean; solids: number; badFaces: number[]; badEdges: number[]; open: number[]; pinched: number; short: number[]; tolerance: number; inverted: boolean };

export async function showCheck(app: AppContext, repair?: (bodies: string[]) => void): Promise<void> {
  const picked = bodiesOf(app.selection);
  const w = frame(app, tr("Check Geometry"), "check");
  const all = await ask<GC[]>(app, w, "checkGeometry", { bodies: picked.length ? picked : undefined });
  if (!all) return;
  const badIds: string[] = [];
  for (const g of all) {
    const issues: string[] = [];
    if (!g.valid) issues.push(tr("the kernel's check fails"));
    if (g.badFaces.length) issues.push(`${tr("faces wrong")}: ${g.badFaces.length}`);
    if (g.badEdges.length) issues.push(`${tr("edges wrong")}: ${g.badEdges.length}`);
    if (g.open.length) issues.push(`${tr("open edges (gaps)")}: ${g.open.length}`);
    if (g.pinched) issues.push(`${tr("edges with more than two faces")}: ${g.pinched}`);
    if (g.solids !== 1) issues.push(`${tr("solids")}: ${g.solids}`);
    if (g.short.length) issues.push(`${tr("edges shorter than 0.01 mm")}: ${g.short.length}`);
    if (g.tolerance > 0.01) issues.push(`${tr("loose tolerance")}: ${fmtLen(g.tolerance)}`);
    if (g.inverted) issues.push(tr("turned inside out"));
    const b = el("button", "inspect-body inspect-pair analysis-check");
    b.append(el("div", "inspect-name", `${issues.length ? "⚠" : "✓"} ${nameOf(app, g.body)}`));
    b.dataset.ok = String(!issues.length);
    if (!issues.length) b.append(row(tr("Sound"), `${tr("tolerance")} ${fmtLen(g.tolerance)}`));
    for (const t of issues) b.append(el("div", "inspect-row analysis-issue", t));
    const edges = [...g.badEdges, ...g.open, ...g.short];
    b.addEventListener("click", () => {
      const sel = [...g.badFaces.map((face) => ({ kind: "face" as const, body: g.body, face })), ...edges.map((edge) => ({ kind: "edge" as const, body: g.body, edge }))];
      app.setSelection(sel.length ? sel : [{ kind: "body", body: g.body }]);
    });
    w.append(b);
    if (issues.length) badIds.push(g.body);
  }
  if (!all.length) w.append(note(tr("No bodies")));
  else if (!badIds.length) w.append(el("div", "inspect-ok", tr("Every body is sound.")));
  else {
    w.append(note(tr("Tap a body to pick what is wrong in it.")));
    if (repair) {
      const fix = el("button", "text-btn", tr("Repair Body"));
      fix.addEventListener("click", () => (close(), repair(badIds)));
      w.append(fix);
    }
  }
}

// ------------------------------------------------------------------ Iso Curves

let isoCount = 5;
let isoFlat = false;

export async function showIso(app: AppContext): Promise<void> {
  const picked = bodiesOf(app.selection);
  const w = frame(app, tr("Iso Curves"), "iso");
  const count = el("label", "inspect-row");
  count.append(el("span", "inspect-label", tr("Lines each way, per face")), numberField(isoCount, (v) => ((isoCount = Math.max(1, Math.min(20, Math.round(v)))), void run())));
  const flat = el("label", "inspect-row");
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = isoFlat;
  box.addEventListener("change", () => ((isoFlat = box.checked), void run()));
  flat.append(el("span", "inspect-label", tr("Flat faces too")), box);
  const out = el("div", "analysis-body");
  w.append(count, flat, out);
  const run = async () => {
    out.replaceChildren();
    const lines = await ask<Vec3[][]>(app, out, "isoCurves", { bodies: picked.length ? picked : undefined, n: isoCount, flat: isoFlat });
    if (!lines) return;
    drawLines(app, lines.map((points) => ({ points, color: BLUE })));
    out.dataset.lines = String(lines.length);
    out.append(row(tr("Lines"), String(lines.length)), note(tr("Lines along each face's own directions: how the surface is laid out. Where they bunch up or twist, the surface does too.")));
  };
  await run();
}

// ------------------------------------------------------------------ Parameter Sweep

export async function showSweep(app: AppContext): Promise<void> {
  const doc = app.store.doc;
  const w = frame(app, tr("Parameter Sweep"), "sweep");
  if (!doc.variables.length) return void w.append(note(tr("No variables yet: give a size a name first (Variables).")));
  const pick = el("div", "panel-buttons analysis-vars");
  let name = doc.variables[0].name;
  const from = el("label", "inspect-row");
  const to = el("label", "inspect-row");
  const steps = el("label", "inspect-row");
  const cur = () => {
    const v = Number(String(doc.variables.find((x) => x.name === name)?.expr ?? "").replace(",", "."));
    return Number.isFinite(v) ? v : 10;
  };
  let a = cur() * 0.5;
  let b = cur() * 1.5;
  let n = 5;
  const fromF = numberField(a, (v) => (a = v));
  const toF = numberField(b, (v) => (b = v));
  const stepsF = numberField(n, (v) => (n = Math.max(2, Math.min(12, Math.round(v)))));
  from.append(el("span", "inspect-label", tr("From value")), fromF);
  to.append(el("span", "inspect-label", tr("To value")), toF);
  steps.append(el("span", "inspect-label", tr("Values")), stepsF);
  for (const v of doc.variables) {
    const btn = el("button", "text-btn", v.name);
    btn.dataset.name = v.name;
    btn.addEventListener("click", () => {
      name = v.name;
      a = +(cur() * 0.5).toPrecision(4);
      b = +(cur() * 1.5).toPrecision(4);
      fromF.value = String(a);
      toF.value = String(b);
      for (const x of pick.querySelectorAll("button")) x.classList.toggle("active", x === btn);
    });
    pick.append(btn);
  }
  (pick.firstElementChild as HTMLElement).classList.add("active");
  const go = el("button", "text-btn primary analysis-go", tr("Work out"));
  const table = el("div", "analysis-table");
  w.append(note(tr("The variable stepped from one value to another; the model made at each (nothing in the project changes).")), pick, from, to, steps, go, table);
  go.addEventListener("click", async () => {
    go.disabled = true;
    table.replaceChildren();
    const head = el("div", "analysis-tr analysis-th");
    for (const t of [name, tr("Volume"), tr("Mass"), tr("Size X × Y × Z"), ""]) head.append(el("span", "", t));
    table.append(head);
    for (let i = 0; i < n; i++) {
      if (win !== w) return;
      const value = +(a + ((b - a) * i) / (n - 1)).toPrecision(6);
      const tr_ = el("div", "analysis-tr");
      tr_.dataset.value = String(value);
      tr_.append(el("span", "", String(value)));
      table.append(tr_);
      try {
        const d = configDoc(doc, { name: "sweep", values: { [name]: String(value) }, off: [], steps: [] });
        try {
          resolveDoc(d);
        } finally {
          setUnits(doc.units);
          setVariables(doc.variables);
        }
        const props = await app.kernel.properties(d.features as never);
        const vol = props.reduce((s, p) => s + p.volume, 0);
        let kg = 0;
        let massed = 0;
        for (const p of props) {
          const m = materialOf(doc, p.id);
          if (m) (kg += massOf(m, p.volume)), massed++;
        }
        const lo = [0, 1, 2].map((k) => Math.min(...props.map((p) => p.box[0][k])));
        const hi = [0, 1, 2].map((k) => Math.max(...props.map((p) => p.box[1][k])));
        tr_.dataset.volume = String(vol);
        tr_.append(el("span", "", fmtVolume(vol)), el("span", "", massed ? `${(kg * 1000).toPrecision(4)} g` : "-"), el("span", "", props.length ? [0, 1, 2].map((k) => fmtLen(hi[k] - lo[k])).join(" × ") : "-"));
        const use = el("button", "text-btn", tr("Use"));
        use.title = tr("Give the variable this value");
        use.addEventListener("click", () => {
          app.store.commit((dd) => {
            dd.variables = dd.variables.map((v) => (v.name === name ? { ...v, expr: String(value) } : v));
          });
          close();
        });
        tr_.append(use);
      } catch (e) {
        tr_.dataset.failed = "1";
        tr_.append(el("span", "analysis-issue", String((e as Error).message ?? e).slice(0, 60)));
      }
    }
    go.disabled = false;
  });
}

export function closeAnalysis(): void {
  close();
}
