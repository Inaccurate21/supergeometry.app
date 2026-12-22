// Inspect (as Fusion's): a body's physical properties - mass by its material, volume, area, centre of mass, size -
// and the bodies that run into each other (Interference), each pair with what is in both. In a window of its own,
// over the model, worked out on the solids.

import { identicalGroups } from "../doc/sameBodies";
import { fmtArea, fmtMass, fmtVolume, bodyMass, materialOf } from "../bim/materials";
import type { BodyProps, Interference } from "../kernel/protocol";
import { bodiesOf, type AppContext } from "../tools/tool";
import { fmtLen } from "../units";
import { tr } from "../i18n";
import { el } from "./ui";
import { principal, shifted, type Mat3 } from "../kernel/inertia";

let win: HTMLElement | null = null;

function close(): void {
  win?.remove();
  win = null;
}

function frame(title: string): HTMLElement {
  close();
  win = el("div", "sel-filter inspect-win");
  const head = el("div", "sel-filter-head");
  head.append(el("span", "", title));
  const x = el("button", "sel-filter-btn", "×");
  x.title = tr("Close");
  x.addEventListener("click", close);
  head.append(x);
  win.append(head);
  document.body.append(win);
  return win;
}

const xyz = (v: number[]) => v.map((c) => fmtLen(c)).join(", ");
/** A moment of inertia (kg·mm²), in kg·m² once it is big, to 4 figures. */
export function fmtInertia(kgmm2: number): string {
  const big = Math.abs(kgmm2) >= 1e5;
  const v = big ? kgmm2 / 1e6 : kgmm2;
  const n = Math.abs(v) < 1e-12 ? "0" : Number(v.toPrecision(4)).toString();
  return `${n} ${big ? "kg·m²" : "kg·mm²"}`;
}
const three = (a: number, b: number, c: number) => [a, b, c].map(fmtInertia).join(" · ");
/** A body's (or bodies') moments of inertia: about the centre of mass, its products, the principal ones, about the origin. */
function inertiaRows(box: HTMLElement, t: Mat3, kg: number, c: number[]): void {
  const sub = el("details", "inspect-inertia");
  sub.append(el("summary", "inspect-label", tr("Moments of inertia")));
  const p = principal(t);
  const o = shifted(t, kg, c, [0, 0, 0]);
  sub.append(
    row(tr("At the centre of mass: Ixx · Iyy · Izz"), three(t[0], t[4], t[8])),
    row(tr("Products: Ixy · Iyz · Izx"), three(t[1], t[5], t[2])),
    row(tr("Principal: I1 · I2 · I3"), three(...p.moments)),
    row(tr("Principal axes"), p.axes.map((a) => `(${a.map((x) => (Math.abs(x) < 5e-4 ? 0 : x).toFixed(3)).join(", ")})`).join("  ")),
    row(tr("Radii of gyration"), p.moments.map((m) => fmtLen(Math.sqrt(Math.max(m, 0) / kg))).join(" · ")),
    row(tr("At the origin: Ixx · Iyy · Izz"), three(o[0], o[4], o[8])),
  );
  sub.open = true;
  box.append(sub);
}
const row = (label: string, value: string) => {
  const r = el("div", "inspect-row");
  r.append(el("span", "inspect-label", label), el("span", "inspect-value", value));
  return r;
};

/** Physical Properties open again with what is there now, if its window is up (a material given while it shows: it
 * still said "none" and asked for one). */
export function refreshProperties(app: AppContext): void {
  if (win?.dataset.kind === "props") void showProperties(app);
}

/** Physical Properties: of the bodies picked (all of them, none picked), each and together. */
export async function showProperties(app: AppContext): Promise<void> {
  const picked = bodiesOf(app.selection);
  const w = frame(tr("Physical Properties"));
  w.dataset.kind = "props";
  w.append(el("div", "var-empty", tr("Measuring…")));
  let all: BodyProps[];
  try {
    all = await app.kernel.properties(app.store.doc.features as never);
  } catch (e) {
    if (win === w) w.lastElementChild!.textContent = String((e as Error).message ?? e);
    return;
  }
  if (win !== w) return;
  w.lastElementChild!.remove();
  const list = picked.length ? all.filter((p) => picked.includes(p.id)) : all;
  if (!list.length) return void w.append(el("div", "var-empty", tr("No bodies")));
  let mass = 0;
  let massed = 0;
  let vol = 0;
  let area = 0;
  const moment: [number, number, number] = [0, 0, 0];
  const parts: { t: Mat3; kg: number; c: number[] }[] = [];
  for (const p of list) {
    const m = materialOf(app.store.doc, p.id);
    const given = app.store.doc.massOverride?.[p.id];
    const kg = bodyMass(app.store.doc, p.id, p.volume);
    const box = el("div", "inspect-body");
    box.append(el("div", "inspect-name", p.name));
    box.append(row(tr("Material"), m ? m.name : tr("none (More → BIM → Materials)")));
    if (kg !== null) box.append(row(tr("Mass"), `${fmtMass(kg)}${given ? ` (${tr("given")})` : ""}`));
    // The mass given by hand (a bought part, a part not modelled inside): used in place of its material's.
    const set = el("button", "sel-filter-btn inspect-mass-btn", tr(given ? "Change given mass…" : "Give mass…"));
    set.addEventListener("click", async () => {
      const got = await app.ui.dialog("Mass", [{ key: "kg", label: "Mass (kg) - empty: by material", value: given ? String(given) : "" }]);
      if (!got) return;
      const v = Number(String(got.kg ?? "").replace(",", "."));
      app.store.commit((d) => {
        d.massOverride ??= {};
        if (v > 0) d.massOverride[p.id] = v;
        else delete d.massOverride[p.id];
        if (!Object.keys(d.massOverride).length) delete d.massOverride;
      });
      void showProperties(app);
    });
    box.append(set);
    box.append(row(tr("Volume"), p.volume > 0 ? fmtVolume(p.volume) : tr("open surface")));
    box.append(row(tr("Area"), fmtArea(p.area)));
    if (p.volume > 0) box.append(row(tr("Centre of mass"), xyz(p.center)));
    // (Its inertia as of its mass: density 1 times kg per mm³.)
    const it = kg !== null && p.inertia && p.volume > 0 ? (p.inertia.map((x) => (x * kg) / p.volume) as Mat3) : null;
    if (it) inertiaRows(box, it, kg!, p.center);
    else if (p.volume > 0 && kg === null) box.append(row(tr("Moments of inertia"), tr("give it a material first")));
    const size = [0, 1, 2].map((k) => p.box[1][k] - p.box[0][k]);
    box.append(row(tr("Size X × Y × Z"), size.map((c) => fmtLen(c)).join(" × ")));
    w.append(box);
    if (kg !== null) (mass += kg), massed++;
    if (it) parts.push({ t: it, kg: kg!, c: p.center });
    vol += p.volume;
    area += p.area;
    for (let k = 0; k < 3; k++) moment[k] += p.center[k] * p.volume;
  }
  if (list.length > 1) {
    const box = el("div", "inspect-body inspect-total");
    box.append(el("div", "inspect-name", `${tr("Together")} (${list.length})`));
    if (massed) box.append(row(tr("Mass"), `${fmtMass(mass)}${massed < list.length ? ` (${massed}/${list.length})` : ""}`));
    box.append(row(tr("Volume"), fmtVolume(vol)), row(tr("Area"), fmtArea(area)));
    if (vol > 0) box.append(row(tr("Centre of mass"), xyz(moment.map((c) => c / vol))));
    // (All of them as one: each one's moved to the mass's common centre and added.)
    if (parts.length === list.length && mass > 0) {
      const g = [0, 1, 2].map((k) => parts.reduce((a, q) => a + q.kg * q.c[k], 0) / mass);
      const sum = parts.reduce((a, q) => shifted(q.t, q.kg, q.c, g).map((x, i) => a[i] + x) as Mat3, [0, 0, 0, 0, 0, 0, 0, 0, 0] as Mat3);
      inertiaRows(box, sum, mass, g);
    }
    w.append(box);
  }
  w.append(el("div", "var-empty", picked.length ? tr("Of the bodies picked.") : tr("Of every body - pick some first for just those.")));
}

/** Step times: how long each step took the last time it was built, the slowest first (a row picks the step in the timeline). */
export function showStepTimes(app: AppContext, times: Record<string, number>): void {
  const w = frame(tr("Step times"));
  const steps = app.store.doc.features.filter((f) => !f.suppressed && times[f.id] !== undefined);
  if (!steps.length) return void w.append(el("div", "var-empty", tr("No steps built yet")));
  const total = steps.reduce((s, f) => s + times[f.id], 0);
  w.append(row(tr("All steps"), fmtMs(total)));
  for (const f of [...steps].sort((a, b) => times[b.id] - times[a.id]).slice(0, 40)) {
    const r = row(tr(f.name), `${fmtMs(times[f.id])} · ${Math.round((100 * times[f.id]) / Math.max(total, 1e-9))}%`);
    r.classList.add("inspect-step");
    w.append(r);
  }
  w.append(el("div", "var-empty", tr("The time of each step the last time it was built; a step not changed since is reused, not built again.")));
}

/** A time for people: ms under a second, s above. */
export const fmtMs = (ms: number): string => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(ms < 10000 ? 2 : 1)} s`);

/** Interference: the bodies (picked, or all) that run into each other, two by two. A row picks both. */
export async function showInterference(app: AppContext): Promise<void> {
  const picked = bodiesOf(app.selection);
  const w = frame(tr("Interference"));
  w.append(el("div", "var-empty", tr("Checking…")));
  let pairs: Interference[];
  try {
    pairs = await app.kernel.interference(app.store.doc.features as never, picked.length > 1 ? picked : undefined);
  } catch (e) {
    if (win === w) w.lastElementChild!.textContent = String((e as Error).message ?? e);
    return;
  }
  if (win !== w) return;
  w.lastElementChild!.remove();
  // (A name given by the person as it is; the app's own "Body 1" in the person's language - the line is two names in one.)
  const name = (id: string) => app.store.doc.names?.[id] ?? tr(app.result?.bodies.find((b) => b.id === id)?.name ?? id);
  if (!pairs.length) {
    w.append(el("div", "inspect-ok", tr("No bodies run into each other.")));
    return;
  }
  for (const p of pairs) {
    const b = el("button", "inspect-body inspect-pair");
    b.append(el("div", "inspect-name", `${name(p.a)} ↔ ${name(p.b)}`));
    b.append(row(tr("In both"), fmtVolume(p.volume)));
    b.append(row(tr("Where"), xyz(p.center)));
    b.title = tr("Pick both bodies");
    b.addEventListener("click", () => app.setSelection([{ kind: "body", body: p.a }, { kind: "body", body: p.b }]));
    w.append(b);
  }
  w.append(el("div", "var-empty", `${pairs.length} ${tr(pairs.length === 1 ? "pair overlaps" : "pairs overlap")} - ${tr("tap one to pick its bodies.")}`));
}

/** Find Identical Bodies: the same part however placed or turned (volume, area and inertia alike), in groups. */
export async function showIdentical(app: AppContext): Promise<void> {
  const w = frame(tr("Identical Bodies"));
  w.append(el("div", "var-empty", tr("Checking…")));
  let groups: string[][];
  try {
    groups = identicalGroups(await app.kernel.properties(app.store.doc.features as never));
  } catch (e) {
    if (win === w) w.lastElementChild!.textContent = String((e as Error).message ?? e);
    return;
  }
  if (win !== w) return;
  w.lastElementChild!.remove();
  const name = (id: string) => app.store.doc.names?.[id] ?? tr(app.result?.bodies.find((b) => b.id === id)?.name ?? id);
  if (!groups.length) {
    w.append(el("div", "inspect-ok", tr("No two bodies are the same.")));
    return;
  }
  for (const g of groups) {
    const b = el("button", "inspect-body inspect-pair");
    b.append(el("div", "inspect-name", g.map(name).join(", ")));
    b.append(row(tr("Copies"), String(g.length)));
    b.title = tr("Pick them");
    b.dataset.ids = g.join(",");
    b.addEventListener("click", () => app.setSelection(g.map((body) => ({ kind: "body" as const, body }))));
    w.append(b);
  }
  w.append(el("div", "var-empty", tr("The same volume, area and inertia: the same part, however placed or turned. Tap a group to pick its bodies.")));
}
