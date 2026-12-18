// Configurations as a table: a row for each version of the part, a column for each variable (typed right in its cell;
// empty: the project's own value), which steps are switched off in it, and its size once worked out. Put one on the
// part, take the part as it is now into one, copy, rename, reorder, delete; every configuration exported at once (a
// file each, in one ZIP) or the table as CSV.

import { zipSync } from "fflate";
import { configCsv, configDoc, deleteConfig, duplicateConfig, freeConfigName, isAsConfig, moveConfig, renameConfig, saveConfig, setConfigStep, setConfigValue, applyConfig } from "../doc/configurations";
import { resolveDoc } from "../doc/params";
import type { Configuration, ProjectDoc } from "../doc/types";
import { saveFile } from "../io/save";
import type { BodyProps } from "../kernel/protocol";
import type { KernelClient } from "../kernel/client";
import { setUnits, setVariables } from "../units";
import { tr } from "../i18n";
import { icons } from "./icons";
import type { UI } from "./ui";

export interface ConfigHost {
  readonly store: { readonly doc: ProjectDoc; commit(fn: (d: ProjectDoc) => void): void };
  readonly kernel: KernelClient;
  readonly ui: UI;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const btn = (label: string, run: () => void, cls = "text-btn"): HTMLButtonElement => {
  const b = el("button", cls, label);
  b.type = "button";
  b.addEventListener("click", run);
  return b;
};
const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "_").trim() || "part";

/** The project worked out as the configuration has it (the page's variables put back after). */
function resolved(doc: ProjectDoc, c: Configuration): ProjectDoc {
  const d = configDoc(doc, c);
  try {
    resolveDoc(d);
  } finally {
    setUnits(doc.units);
    setVariables(doc.variables);
  }
  return d;
}

let open: HTMLElement | null = null;

export function openConfigurations(host: ConfigHost): void {
  open?.remove();
  const back = el("div", "dialog-back");
  const box = el("div", "dialog config-table");
  const head = el("div", "library-head");
  const x = btn("", () => close(), "icon-btn library-close");
  x.innerHTML = icons.close;
  x.title = "Close";
  head.append(el("div", "panel-title", "Configurations"), x);
  const note = el("div", "dialog-note", "Versions of the part in one project: each its variables' values and its steps on or off. Type a value right in its cell (empty: the project's own).");
  const bar = el("div", "rs-buttons");
  const wrap = el("div", "ct-wrap");
  const foot = el("div", "rs-buttons");
  box.append(head, note, bar, wrap, foot);
  back.append(box);
  const close = () => {
    back.remove();
    open = null;
  };
  back.addEventListener("pointerdown", (e) => e.target === back && close());
  box.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") close();
  });
  document.body.append(back);
  // (The keys in the window from the start: Esc closes it before anything in it is touched.)
  box.tabIndex = -1;
  box.focus({ preventScroll: true });
  open = back;
  const sizes = new Map<string, { volume: number; bodies: number } | string>();
  let stepsOf: string | null = null;

  const commit = (fn: (d: ProjectDoc) => void) => {
    host.store.commit(fn);
    fill();
  };

  const fill = () => {
    const doc = host.store.doc;
    const list = doc.configurations ?? [];
    const vars = doc.variables;
    bar.replaceChildren(
      btn("New from the part as it is", async () => {
        const got = await host.ui.dialog("New configuration", [{ key: "name", label: "Name", value: freeConfigName(doc, tr(`Configuration ${list.length + 1}`)) }], "Its variables' values and the steps switched off now.");
        const name = got?.name.trim();
        if (name) commit((d) => saveConfig(d, freeConfigName(d, name)));
      }, "text-btn primary"),
    );
    wrap.replaceChildren();
    if (!list.length) {
      wrap.append(el("div", "rs-note", "No configurations yet. Set the variables and switch steps off as one version of the part should be, then New from the part as it is."));
      foot.replaceChildren();
      return;
    }
    const t = el("table", "ct");
    const hr = el("tr");
    hr.append(el("th", undefined, "Configuration"), ...vars.map((v) => el("th", "no-tr", v.name)), el("th", undefined, "Steps off"), el("th", undefined, "Size"), el("th"));
    t.append(hr);
    for (const [i, c] of list.entries()) {
      const tr = el("tr", c.name === doc.activeConfig ? "on" : "");
      const nameCell = el("td");
      const put = btn(c.name, () => commit((d) => applyConfig(d, c)), "ct-name no-tr");
      put.title = "Put it on the part";
      const mark = c.name === doc.activeConfig ? el("span", "ct-mark", isAsConfig(doc, c) ? "on the part" : "on the part, changed since") : null;
      nameCell.append(put, ...(mark ? [mark] : []));
      tr.append(nameCell);
      for (const v of vars) {
        const td = el("td");
        const inp = el("input", "ct-cell");
        inp.value = c.values[v.name] ?? "";
        inp.placeholder = v.expr;
        inp.title = `${v.name} in ${c.name} (empty: ${v.expr}, the project's)`;
        inp.addEventListener("change", () => commit((d) => setConfigValue(d, c.name, v.name, inp.value)));
        td.append(inp);
        tr.append(td);
      }
      const offTd = el("td");
      offTd.append(btn(c.off.length ? `${c.off.length}` : "none", () => ((stepsOf = stepsOf === c.name ? null : c.name), fill()), "text-btn ct-steps"));
      tr.append(offTd);
      const s = sizes.get(c.name);
      tr.append(el("td", "ct-size no-tr", s === undefined ? "" : typeof s === "string" ? s : `${(s.volume / 1000).toFixed(2)} cm³ · ${s.bodies}`));
      const act = el("td", "ct-act");
      const ib = (icon: keyof typeof icons, title: string, run: () => void, disabled = false) => {
        const b = btn("", run, "icon-btn rs-mini");
        b.innerHTML = icons[icon];
        b.title = title;
        b.disabled = disabled;
        return b;
      };
      act.append(
        ib("camera", "Take the part as it is now into it", () => commit((d) => saveConfig(d, c.name))),
        ib("copy", "Copy it", () => commit((d) => void duplicateConfig(d, c.name))),
        ib("rename", "Rename", async () => {
          const got = await host.ui.dialog("Rename the configuration", [{ key: "name", label: "Name", value: c.name }]);
          if (!got) return;
          let ok = true;
          host.store.commit((d) => (ok = renameConfig(d, c.name, got.name)));
          if (!ok) host.ui.toast("That name is empty or taken", "error");
          fill();
        }),
        ib("foldUp", "Earlier", () => commit((d) => moveConfig(d, c.name)), i === 0),
        ib("trash", "Delete (the part stays as it is)", () => commit((d) => deleteConfig(d, c.name))),
      );
      tr.append(act);
      t.append(tr);
      if (stepsOf === c.name) {
        const sr = el("tr", "ct-stepsrow");
        const td = el("td");
        td.colSpan = vars.length + 4;
        const grid = el("div", "ct-stepgrid");
        for (const f of doc.features) {
          const l = el("label", "ct-step");
          const cb = el("input");
          cb.type = "checkbox";
          cb.checked = !c.off.includes(f.id);
          cb.addEventListener("change", () => commit((d) => setConfigStep(d, c.name, f.id, !cb.checked)));
          l.append(cb, el("span", "no-tr", f.name));
          grid.append(l);
        }
        td.append(el("div", "rs-note", `The steps in ${c.name}: ticked are on.`), grid);
        sr.append(td);
        t.append(sr);
      }
    }
    wrap.append(t);

    const fmt = el("select", "rs-select");
    for (const [id, label] of [["step", "STEP"], ["stl", "STL"]]) {
      const o = el("option", undefined, label);
      o.value = id;
      fmt.append(o);
    }
    foot.replaceChildren(
      btn("Work out sizes", () => void workSizes(), "text-btn"),
      el("span", "rs-dim", "Export each:"),
      fmt,
      btn("Export all (ZIP)", () => void exportAll(fmt.value as "step" | "stl"), "text-btn"),
      btn("Table as CSV", () => saveFile(new Blob([configCsv(host.store.doc)], { type: "text/csv" }), `${safe(host.store.doc.name)} - configurations.csv`)),
    );
  };

  const workSizes = async () => {
    const doc = host.store.doc;
    for (const c of doc.configurations ?? []) {
      sizes.set(c.name, "…");
      fill();
      try {
        const props: BodyProps[] = await host.kernel.properties(resolved(doc, c).features);
        sizes.set(c.name, { volume: props.reduce((s, p) => s + p.volume, 0), bodies: props.length });
      } catch (e) {
        sizes.set(c.name, e instanceof Error ? e.message.slice(0, 40) : "failed");
      }
      fill();
    }
  };

  const exportAll = async (format: "step" | "stl") => {
    const doc = host.store.doc;
    const files: Record<string, Uint8Array> = {};
    host.ui.setHint("Exporting the configurations…");
    for (const c of doc.configurations ?? []) {
      try {
        const d = resolved(doc, c);
        const blob = await host.kernel.export(d.features, format, undefined, doc.colors, doc.names);
        files[`${safe(doc.name)} - ${safe(c.name)}.${format}`] = new Uint8Array(await blob.arrayBuffer());
      } catch (e) {
        host.ui.toast(`${c.name}: ${e instanceof Error ? e.message : String(e)}`, "error");
      }
    }
    host.ui.setHint(null);
    if (Object.keys(files).length) saveFile(new Blob([zipSync(files)], { type: "application/zip" }), `${safe(doc.name)} - configurations.zip`);
  };

  fill();
}
