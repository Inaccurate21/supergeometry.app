// Print / Share: the choices for the 3MF, in its window (what the window says is in printWords.ts).

import { settings } from "../settings";
import { typedSetting } from "./printWords";
import { el } from "./ui";

/** The choices for the 3MF, in the window. */
export function printChoices(ui: { toast(text: string, kind?: "error"): void }): HTMLElement {
  const box = el("div", "print-how");
  const lay = el("label", "");
  const tick = el("input", "");
  tick.type = "checkbox";
  tick.checked = settings.value.printLay;
  tick.addEventListener("change", () => settings.set("printLay", tick.checked));
  lay.append(el("span", "", "3MF: lay the parts out, best way up"), tick);
  const sizes = el("div", "print-sizes");
  const field = (label: string, key: "printWallLoops" | "printInfillPct" | "printLayer", lo: number, hi: number, none: number, whole: boolean) => {
    const row = el("label", "");
    const input = el("input", "");
    input.type = "text";
    input.inputMode = "decimal";
    input.placeholder = "slicer's";
    const show = () => (input.value = settings.value[key] === none ? "" : String(settings.value[key]));
    show();
    input.addEventListener("change", () => {
      const v = typedSetting(input.value, lo, hi, none);
      if (v === null) ui.toast(`"${input.value.trim()}" is not a number`, "error");
      else settings.set(key, whole && v !== none ? Math.round(v) : v);
      show();
    });
    row.append(el("span", "", label), input);
    sizes.append(row);
  };
  field("Walls", "printWallLoops", 1, 20, 0, true);
  field("Infill %", "printInfillPct", 0, 100, -1, true);
  field("Layer mm", "printLayer", 0.04, 1, 0, false);
  const row = el("label", "");
  const pick = el("select", "");
  for (const [v, t] of [["slicer", "slicer's"], ["on", "On"], ["off", "Off"]]) {
    const o = el("option", "", t);
    o.value = v;
    pick.append(o);
  }
  pick.value = settings.value.printSupport;
  pick.addEventListener("change", () => settings.set("printSupport", pick.value as "slicer" | "on" | "off"));
  row.append(el("span", "", "Supports"), pick);
  sizes.append(row);
  box.append(lay, sizes, el("div", "print-note", "Bambu Studio and OrcaSlicer read these from the 3MF. Left empty, the slicer's own are used."));
  return box;
}
