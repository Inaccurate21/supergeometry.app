// More → Scripts: write a few lines that make steps (src/scripting/script.ts), run them, keep them on this device.
// What a script made goes into History as steps like any other; one Undo takes all of it back.

import type { Feature, ProjectDoc, Variable } from "../doc/types";
import { EXAMPLES, type ScriptContext, type ScriptResult } from "../scripting/script";
import { settings } from "../settings";
import { tr } from "../i18n";
import { icons } from "./icons";
import type { UI } from "./ui";

export interface ScriptsHost {
  ui: UI;
  doc(): ProjectDoc;
  bodies(): { id: string; name: string }[];
  values(): Record<string, number>;
  /** The steps and variables added together (one Undo). */
  apply(features: Feature[], variables: Variable[]): void;
}

/** How long a script may run (ms). */
export const SCRIPT_TIME = 10000;

/** A script run in its own worker: its steps, or why not. */
export function runInWorker(code: string, ctx: ScriptContext, ms = SCRIPT_TIME): Promise<ScriptResult> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL("../scripting/scriptWorker.ts", import.meta.url), { type: "module" });
    const timer = setTimeout(() => (w.terminate(), reject(new Error(`It ran longer than ${ms / 1000} s and was stopped (a loop that never ends?)`))), ms);
    w.onmessage = (e: MessageEvent<{ result?: ScriptResult; error?: string; line?: number }>) => {
      clearTimeout(timer);
      w.terminate();
      if (e.data.result) resolve(e.data.result);
      else reject(new Error(`${e.data.error ?? "It failed"}${e.data.line && e.data.line > 0 ? ` (line ${e.data.line})` : ""}`));
    };
    w.onerror = (e) => (clearTimeout(timer), w.terminate(), reject(new Error(e.message || "The script could not start")));
    w.postMessage({ code, ctx, stamp: Date.now().toString(36) });
  });
}

const HELP = `sketch("XY" | "XZ" | "YZ", offset)  → s.rect(x0,y0,x1,y1) · s.centerRect(cx,cy,w,h) · s.circle(cx,cy,r) · s.line(ax,ay,bx,by) · s.polyline([[x,y],…], closed) · s.polygon(cx,cy,r,sides)
extrude(s, distance, "new" | "join" | "cut" | "intersect", body) → body
move(b, dx,dy,dz) · rotate(b, angle, "Z", [ox,oy,oz]) · copy(b, dx,dy,dz) → body · pattern(b, count, spacing, [dx,dy,dz]) → bodies · circular(b, count, angle, "Z") → bodies
union(a, b, …) · subtract(a, b, …) · intersect(a, b, …) · variable("name", "expr") · value("name") · bodies() · print(…)`;

let open: HTMLElement | null = null;

export function openScripts(host: ScriptsHost): void {
  if (open?.isConnected) return;
  const { ui } = host;
  const back = document.createElement("div");
  back.className = "dialog-back";
  const box = document.createElement("div");
  box.className = "dialog scripts";
  open = back;
  const head = document.createElement("div");
  head.className = "library-head";
  const title = document.createElement("div");
  title.className = "panel-title";
  title.textContent = "Scripts";
  const x = document.createElement("button");
  x.className = "icon-btn library-close";
  x.title = "Close";
  x.innerHTML = icons.close;
  const close = () => back.remove();
  x.addEventListener("click", close);
  head.append(title, x);

  const pick = document.createElement("select");
  pick.className = "scripts-pick";
  const fillPick = (value = "") => {
    pick.replaceChildren();
    const opt = (v: string, label: string) => {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = label;
      return o;
    };
    pick.append(opt("", "— Open a script —"));
    const mine = settings.value.scripts;
    if (mine.length) {
      const g = document.createElement("optgroup");
      g.label = "Mine";
      mine.forEach((s, i) => g.append(opt(`m${i}`, s.name)));
      pick.append(g);
    }
    const g = document.createElement("optgroup");
    g.label = "Examples";
    EXAMPLES.forEach((s, i) => g.append(opt(`e${i}`, s.name)));
    pick.append(g);
    pick.value = value;
  };
  fillPick();
  const code = document.createElement("textarea");
  code.className = "scripts-code";
  code.spellcheck = false;
  code.value = EXAMPLES[0].code;
  let name = "";
  pick.addEventListener("change", () => {
    const v = pick.value;
    const s = v.startsWith("m") ? settings.value.scripts[Number(v.slice(1))] : v.startsWith("e") ? EXAMPLES[Number(v.slice(1))] : null;
    if (s) (code.value = s.code), (name = v.startsWith("m") ? s.name : "");
  });
  // Tab puts in two spaces (it would leave the box).
  code.addEventListener("keydown", (e) => {
    // (Keys typed are the script's, not the app's shortcuts - but Esc closes the window, as in any other.)
    if (e.key === "Escape") return;
    e.stopPropagation();
    if (e.key === "Tab") {
      e.preventDefault();
      code.setRangeText("  ", code.selectionStart, code.selectionEnd, "end");
    }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) (e.preventDefault(), void run());
  });
  const help = document.createElement("details");
  help.className = "scripts-help";
  const sum = document.createElement("summary");
  sum.textContent = "What a script can use";
  const pre = document.createElement("pre");
  pre.textContent = HELP;
  help.append(sum, pre);
  const out = document.createElement("pre");
  out.className = "scripts-out";
  const row = document.createElement("div");
  row.className = "panel-buttons";
  const btn = (label: string, primary: boolean, fn: () => void) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = primary ? "text-btn primary" : "text-btn";
    b.textContent = label;
    b.addEventListener("click", fn);
    row.append(b);
    return b;
  };
  btn("Save", false, async () => {
    const r = await ui.dialog("Keep the script", [{ key: "name", label: "Name", value: name || tr("My script") }]);
    if (!r?.name.trim()) return;
    name = r.name.trim();
    const list = settings.value.scripts.filter((s) => s.name !== name);
    settings.set("scripts", [...list, { name, code: code.value }]);
    fillPick(`m${settings.value.scripts.findIndex((s) => s.name === name)}`);
    ui.toast(`Kept “${name}”`);
  });
  btn("Delete", false, async () => {
    if (!name) return void ui.toast("Open one of your scripts to delete it");
    const ok = await ui.ask(`Delete “${name}”?`, "", [{ id: "del", label: "Delete", primary: true }]);
    if (ok !== "del") return;
    settings.set("scripts", settings.value.scripts.filter((s) => s.name !== name));
    name = "";
    fillPick();
  });
  const runBtn = btn("Run", true, () => void run());
  const run = async () => {
    runBtn.disabled = true;
    out.className = "scripts-out";
    out.textContent = "Running…";
    try {
      const ctx: ScriptContext = { bodies: host.bodies(), variables: host.doc().variables ?? [], values: host.values() };
      const r = await runInWorker(code.value, ctx);
      if (!r.features.length && !r.variables.length) out.textContent = [...r.log, "It made no steps."].join("\n");
      else {
        host.apply(r.features, r.variables);
        out.textContent = [...r.log, `Added ${r.features.length} step${r.features.length === 1 ? "" : "s"}${r.variables.length ? ` and ${r.variables.length} variable${r.variables.length === 1 ? "" : "s"}` : ""} (one Undo takes them back).`].join("\n");
      }
    } catch (err) {
      out.className = "scripts-out error";
      out.textContent = err instanceof Error ? err.message : String(err);
    }
    runBtn.disabled = false;
    // (Turned off while it ran, the button lost the keys: given back, so Esc still closes the window.)
    if (back.isConnected) runBtn.focus({ preventScroll: true });
  };
  box.append(head, pick, code, help, out, row);
  back.append(box);
  back.addEventListener("pointerdown", (e) => e.target === back && close());
  box.addEventListener("keydown", (e) => e.key === "Escape" && close());
  document.body.append(back);
  code.focus();
}
