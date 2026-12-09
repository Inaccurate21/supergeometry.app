// 3D annotations (product and manufacturing information): notes, datum letters, geometric tolerance frames and
// surface finish symbols put on the model itself, each on a face with a leader to its label - kept with the pinned
// measurements, shown in the view, dragged where they read best.

import type { Vec3 } from "../doc/types";
import type { AppContext } from "./tool";

export type PmiKind = "note" | "datum" | "fcf" | "surface";

/** Geometric characteristics (ISO 1101): their symbols. */
export const GDT: { id: string; label: string; sym: string }[] = [
  { id: "flatness", label: "Flatness", sym: "⏥" },
  { id: "straightness", label: "Straightness", sym: "⏤" },
  { id: "circularity", label: "Roundness", sym: "○" },
  { id: "cylindricity", label: "Cylindricity", sym: "⌭" },
  { id: "parallelism", label: "Parallelism", sym: "∥" },
  { id: "perpendicularity", label: "Perpendicularity", sym: "⟂" },
  { id: "angularity", label: "Angularity", sym: "∠" },
  { id: "position", label: "Position", sym: "⌖" },
  { id: "concentricity", label: "Concentricity", sym: "◎" },
  { id: "symmetry", label: "Symmetry", sym: "⌯" },
  { id: "profileSurface", label: "Profile of a surface", sym: "⌓" },
  { id: "runout", label: "Circular run-out", sym: "↗" },
  { id: "totalRunout", label: "Total run-out", sym: "⌰" },
];

/** A tolerance frame's text: its cells split by "|" (symbol | tolerance | datums…). */
export function fcfText(sym: string, tol: string, datums: string[]): string {
  return [sym, tol.trim(), ...datums.map((d) => d.trim()).filter(Boolean)].join("|");
}

/** A label's look: the cells of a frame boxed, a datum letter in a box on a triangle, a finish on its tick. */
export function pmiHTML(kind: PmiKind, text: string): string {
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  if (kind === "fcf") return `<span class="pmi-frame">${text.split("|").map((c) => `<span>${esc(c)}</span>`).join("")}</span>`;
  if (kind === "datum") return `<span class="pmi-datum"><span>${esc(text)}</span>▲</span>`;
  if (kind === "surface") return `<span class="pmi-surface">√<sub>${esc(text)}</sub></span>`;
  return esc(text);
}

/** Asked for and pinned on a face (its point `at`, its way out `normal`). */
export async function addPmi(app: AppContext, kind: PmiKind, at: Vec3, normal: Vec3, size: number): Promise<void> {
  let text = "";
  if (kind === "note") {
    const got = await app.ui.dialog("3D Note", [{ key: "t", label: "Text", value: "" }]);
    text = got?.t.trim() ?? "";
  } else if (kind === "datum") {
    const used = new Set(app.store.doc.pins.filter((p) => p.pmi === "datum").map((p) => p.text));
    const next = "ABCDEFGHJKLMNPRSTUVWXYZ".split("").find((l) => !used.has(l)) ?? "A";
    const got = await app.ui.dialog("Datum", [{ key: "t", label: "Letter", value: next }]);
    text = got?.t.trim().toUpperCase() ?? "";
  } else if (kind === "surface") {
    const got = await app.ui.dialog("Surface Finish", [{ key: "t", label: "Roughness", value: "Ra 1.6" }], "As ISO 1302: e.g. Ra 0.8, Ra 3.2, Rz 6.3");
    text = got?.t.trim() ?? "";
  } else {
    const kindPick = await app.ui.ask("Geometric Tolerance", "What is held?", GDT.map((g) => ({ id: g.id, label: `${g.sym}  ${g.label}` })));
    const g = GDT.find((x) => x.id === kindPick);
    if (!g) return;
    const got = await app.ui.dialog(`${g.sym} ${g.label}`, [
      { key: "tol", label: "Tolerance (mm)", value: g.id === "position" ? "⌀0.1" : "0.05" },
      { key: "d", label: "Datums (e.g. A B C)", value: "" },
    ]);
    if (!got) return;
    text = fcfText(g.sym, got.tol, got.d.split(/[\s,|]+/));
  }
  if (!text) return;
  // The label out from the face, a little to the side.
  const k = Math.max(5, size * 0.15);
  const off: Vec3 = [normal[0] * k + k * 0.3, normal[1] * k + k * 0.3, normal[2] * k];
  app.addPin({ name: kind === "fcf" ? "Geometric tolerance" : kind === "datum" ? "Datum" : kind === "surface" ? "Surface finish" : "Note", pmi: kind, text, at, off });
}
