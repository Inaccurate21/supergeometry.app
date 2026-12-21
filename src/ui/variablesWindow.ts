// The list of variables, as Fusion's Parameters: each with its name, its value (or formula) and what it works out
// to, where it is used, and a bin. A name or a value is changed right in its row; New Variable at the bottom. Opened
// by the Variables button at the left (there as soon as the project has a variable). Asked for: "a list of the
// variables, and a button for it at the left, over the calculator".

import type { ProjectDoc } from "../doc/types";
import { applyConfig, isAsConfig, saveConfig } from "../doc/configurations";
import { fmtDeg, bareExpr, evaluate, fmtLen, withUnitOf } from "../units";
import { besideButton } from "./calculator";
import { el } from "./ui";
import { tr } from "../i18n";

export interface VariablesHost {
  readonly store: { readonly doc: ProjectDoc; commit(fn: (d: ProjectDoc) => void): void; onChange?(fn: () => void): void };
  ui: { toast(text: string, kind?: "error"): void; dialog(title: string, fields: { key: string; label: string; value: string }[], note?: string): Promise<Record<string, string> | null> };
  renameVar(from: string, to: string): string | null;
  setVar(name: string, expr: string): boolean;
  /** New Variable (its own window); resolves with the name made. */
  newVariable(): Promise<unknown>;
  /** The tags on the model, on or off. */
  readonly varsOn: boolean;
  showVariables(on: boolean): void;
  /** The configurations as a table (their own window). */
  openConfigurations?(): void;
}

let win: HTMLElement | null = null;
let host: VariablesHost | null = null;

const word = (name: string) => new RegExp(`(^|[^A-Za-z0-9_])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^A-Za-z0-9_])`);

/** How many steps (and other variables) use it. */
function usesOf(doc: ProjectDoc, name: string): number {
  const re = word(name);
  let n = 0;
  for (const f of doc.features) {
    const exprs = Object.values((f as { exprs?: Record<string, string> }).exprs ?? {});
    const cons = f.type === "sketch" ? (f.constraints ?? []).map((c) => c.expr ?? "").filter(Boolean) : [];
    if ([...exprs, ...cons].some((x) => re.test(x))) n++;
  }
  n += doc.variables.filter((v) => v.name !== name && re.test(v.expr)).length;
  return n;
}

export function variablesWindowOpen(): boolean {
  return !!win;
}

/** Drawn again (a variable made, changed or deleted elsewhere). */
export function refreshVariablesWindow(): void {
  if (win && host) draw();
}

export function toggleVariablesWindow(app: VariablesHost): void {
  if (win) {
    win.remove();
    win = null;
    document.querySelector('[data-left="varList"]')?.classList.remove("on");
    return;
  }
  host = app;
  win = el("div", "sel-filter var-list");
  document.body.append(win);
  draw();
  besideButton(win, "varList");
  document.querySelector('[data-left="varList"]')?.classList.add("on");
}

function draw(): void {
  const w = win!;
  const app = host!;
  const doc = app.store.doc;
  w.replaceChildren();
  const head = el("div", "sel-filter-head");
  head.append(el("span", "", `Variables (${doc.variables.length})`));
  const x = el("button", "sel-filter-btn", "×");
  x.title = "Close";
  x.addEventListener("click", () => toggleVariablesWindow(app));
  head.append(x);
  w.append(head);
  if (!doc.variables.length) w.append(el("div", "var-empty", "No variables yet. Make one here, or with ƒx in any value box."));
  for (const v of doc.variables) {
    const row = el("div", "var-row");
    const name = document.createElement("input");
    name.className = "var-name";
    name.value = v.name;
    name.title = "The name: type another to rename it everywhere it is used";
    name.spellcheck = false;
    const value = document.createElement("input");
    value.className = "var-value";
    value.value = bareExpr(v.expr);
    value.title = "Its value or formula (e.g. 40, W*2, wall + 1 mm)";
    value.spellcheck = false;
    const n = evaluate(v.expr) ?? evaluate(v.expr, "angle");
    const is = /deg|°/.test(v.expr) ? (n === null ? "?°" : fmtDeg(n)) : n === null ? "?" : fmtLen(n);
    const info = el("div", "var-info", `= ${is}`);
    const used = usesOf(doc, v.name);
    info.append(el("span", "var-used", used ? ` · used ${used}×` : " · not used"));
    const del = el("button", "sel-filter-btn", "🗑");
    del.title = used ? "Used: change what uses it first" : "Delete";
    del.addEventListener("click", () => {
      if (usesOf(app.store.doc, v.name)) return app.ui.toast(`${v.name} is used ${usesOf(app.store.doc, v.name)}× - change those first`, "error");
      app.store.commit((d) => (d.variables = d.variables.filter((y) => y.name !== v.name)));
      draw();
    });
    const takeName = () => {
      const to = name.value.trim();
      if (!to || to === v.name) return void (name.value = v.name);
      const problem = app.renameVar(v.name, to);
      if (problem) (app.ui.toast(`${v.name} → ${to}: ${problem}`, "error"), (name.value = v.name));
      else draw();
    };
    const takeValue = () => {
      const t = value.value.trim();
      if (!t || t === bareExpr(v.expr)) return void (value.value = bareExpr(v.expr));
      if (!app.setVar(v.name, withUnitOf(t, v.expr))) (app.ui.toast(`"${t}" isn't a valid value for ${v.name}`, "error"), (value.value = bareExpr(v.expr)));
      else draw();
    };
    // (Once: Enter takes it, and the change that follows as the row is drawn again must not take it a second time.)
    let taken = false;
    const once = (take: () => void) => () => {
      if (taken) return;
      taken = true;
      take();
    };
    for (const [box, take] of [[name, once(takeName)], [value, once(takeValue)]] as const) {
      box.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter") take();
        if (e.key === "Escape") ((taken = true), draw());
      });
      box.addEventListener("change", take);
    }
    row.append(name, value, del, info);
    w.append(row);
  }
  w.append(configRow(app));
  const foot = el("div", "sel-filter-profiles");
  const add = el("button", "sel-filter-btn", "+ New Variable");
  add.addEventListener("click", () => void app.newVariable().then(() => draw()));
  const tags = document.createElement("label");
  tags.className = "sel-filter-lab";
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = app.varsOn;
  box.addEventListener("change", () => app.showVariables(box.checked));
  tags.append(box, " On the model");
  tags.title = "A tag on the model where each variable acts";
  foot.append(add, tags);
  w.append(foot);
}

/**
 * Configurations: versions of the part (its variables' values, its steps on or off), chosen from a list - put on the
 * project at once - saved from it as it is now, or deleted.
 */
function configRow(app: VariablesHost): HTMLElement {
  const doc = app.store.doc;
  const box = el("div", "var-configs");
  const list = doc.configurations ?? [];
  const now = list.find((c) => c.name === doc.activeConfig);
  const label = el("div", "var-info", list.length ? `Configuration${now && !isAsConfig(doc, now) ? " (changed since)" : ""}` : "Configurations: none yet - save the part as it is as one");
  box.append(label);
  const row = el("div", "var-row");
  if (list.length) {
    const pick = document.createElement("select");
    pick.className = "var-value";
    for (const c of list) {
      const o = document.createElement("option");
      o.value = c.name;
      o.textContent = c.name;
      o.selected = c.name === doc.activeConfig;
      pick.append(o);
    }
    if (!now) {
      const o = document.createElement("option");
      o.value = "";
      o.textContent = "-";
      o.selected = true;
      pick.prepend(o);
    }
    pick.addEventListener("change", () => {
      const c = (app.store.doc.configurations ?? []).find((x) => x.name === pick.value);
      if (!c) return;
      app.store.commit((d) => applyConfig(d, c));
      draw();
    });
    row.append(pick);
  }
  const save = el("button", "sel-filter-btn", "Save as…");
  save.title = "The part as it is now (its variables, the steps switched off) saved as a configuration";
  save.addEventListener("click", async () => {
    const got = await app.ui.dialog("Save configuration", [{ key: "name", label: "Name", value: doc.activeConfig ?? tr(`Configuration ${list.length + 1}`) }], "Its variables' values and the steps switched off now.");
    const name = got?.name.trim();
    if (!name) return;
    app.store.commit((d) => saveConfig(d, name));
    draw();
  });
  row.append(save);
  if (app.openConfigurations) {
    const table = el("button", "sel-filter-btn", "Table…");
    table.title = "All the configurations side by side: values, steps, sizes, export all";
    table.addEventListener("click", () => app.openConfigurations?.());
    row.append(table);
  }
  if (now) {
    const del = el("button", "sel-filter-btn", "🗑");
    del.title = `Delete the configuration ${now.name} (the part stays as it is)`;
    del.addEventListener("click", () => {
      app.store.commit((d) => {
        d.configurations = (d.configurations ?? []).filter((c) => c.name !== now.name);
        if (!d.configurations.length) delete d.configurations;
        delete d.activeConfig;
      });
      draw();
    });
    row.append(del);
  }
  box.append(row);
  return box;
}
