// Inspect (as Fusion's): a body's physical properties - mass by its material, volume, area, centre of mass, size -
// and the bodies that run into each other (Interference), each pair with what is in both. In a window of its own,
// over the model, worked out on the solids.

import { fmtArea, fmtMass, fmtVolume, massOf, materialOf } from "../bim/materials";
import type { BodyProps, Interference } from "../kernel/protocol";
import { bodiesOf, type AppContext } from "../tools/tool";
import { fmtLen } from "../units";
import { tr } from "../i18n";
import { el } from "./ui";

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
const row = (label: string, value: string) => {
  const r = el("div", "inspect-row");
  r.append(el("span", "inspect-label", label), el("span", "inspect-value", value));
  return r;
};

/** Physical Properties: of the bodies picked (all of them, none picked), each and together. */
export async function showProperties(app: AppContext): Promise<void> {
  const picked = bodiesOf(app.selection);
  const w = frame(tr("Physical Properties"));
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
  for (const p of list) {
    const m = materialOf(app.store.doc, p.id);
    const kg = m ? massOf(m, p.volume) : null;
    const box = el("div", "inspect-body");
    box.append(el("div", "inspect-name", p.name));
    box.append(row(tr("Material"), m ? m.name : tr("none (More → BIM → Materials)")));
    if (kg !== null) box.append(row(tr("Mass"), fmtMass(kg)));
    box.append(row(tr("Volume"), p.volume > 0 ? fmtVolume(p.volume) : tr("open surface")));
    box.append(row(tr("Area"), fmtArea(p.area)));
    if (p.volume > 0) box.append(row(tr("Centre of mass"), xyz(p.center)));
    const size = [0, 1, 2].map((k) => p.box[1][k] - p.box[0][k]);
    box.append(row(tr("Size X × Y × Z"), size.map((c) => fmtLen(c)).join(" × ")));
    w.append(box);
    if (kg !== null) (mass += kg), massed++;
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
    w.append(box);
  }
  w.append(el("div", "var-empty", picked.length ? tr("Of the bodies picked.") : tr("Of every body - pick some first for just those.")));
}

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
  const name = (id: string) => app.result?.bodies.find((b) => b.id === id)?.name ?? id;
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
