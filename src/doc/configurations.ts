// Configurations: one project, several versions of the part - each a name, what its variables are, and which steps
// are switched off in it (an M4 and an M6 bracket; a lid with and without its vent holes). Saved from the project as
// it is, and put back on it with one tap; what is changed after is the project's, until another is saved.

import type { Configuration, ProjectDoc } from "./types";

/** The project as it is now, under a name (the steps there are now; one made later is left as it is when this is put on). */
export function captureConfig(doc: ProjectDoc, name: string): Configuration {
  return {
    name,
    values: Object.fromEntries(doc.variables.map((v) => [v.name, v.expr])),
    steps: doc.features.map((f) => f.id),
    off: doc.features.filter((f) => f.suppressed).map((f) => f.id),
  };
}

/** The configuration put on the project (in the commit's draft): its variables' values, its steps on or off. */
export function applyConfig(doc: ProjectDoc, c: Configuration): void {
  doc.variables = doc.variables.map((v) => (c.values[v.name] !== undefined ? { name: v.name, expr: c.values[v.name] } : v));
  const off = new Set(c.off);
  const known = new Set(c.steps);
  for (const f of doc.features) {
    if (!known.has(f.id)) continue;
    if (off.has(f.id)) f.suppressed = true;
    else delete f.suppressed;
  }
  doc.activeConfig = c.name;
}

/** Saved under that name (replacing one of the same name). */
export function saveConfig(doc: ProjectDoc, name: string): void {
  const c = captureConfig(doc, name);
  doc.configurations = [...(doc.configurations ?? []).filter((x) => x.name !== name), c];
  doc.activeConfig = name;
}

/** Whether the project is still as the configuration has it (nothing changed since it was put on). */
export function isAsConfig(doc: ProjectDoc, c: Configuration): boolean {
  const vals = Object.entries(c.values).every(([k, e]) => (doc.variables.find((v) => v.name === k)?.expr ?? e) === e);
  const off = new Set(c.off);
  const steps = c.steps.every((id) => {
    const f = doc.features.find((x) => x.id === id);
    return !f || !!f.suppressed === off.has(id);
  });
  return vals && steps;
}

/** A copy of the project with the configuration put on (the project itself left as it is). */
export function configDoc(doc: ProjectDoc, c: Configuration): ProjectDoc {
  const d = structuredClone(doc);
  applyConfig(d, c);
  return d;
}

/** The configurations changed one way or another (the list in the commit's draft). */
function edit(doc: ProjectDoc, name: string, fn: (c: Configuration) => Configuration | null): void {
  const list = doc.configurations ?? [];
  const out: Configuration[] = [];
  for (const c of list) {
    if (c.name !== name) out.push(c);
    else {
      const n = fn(structuredClone(c));
      if (n) out.push(n);
    }
  }
  if (out.length) doc.configurations = out;
  else delete doc.configurations;
  if (doc.activeConfig === name && !out.some((c) => c.name === name)) delete doc.activeConfig;
}

/** A name not taken yet ("M6 (2)"). */
export function freeConfigName(doc: ProjectDoc, base: string): string {
  const taken = new Set((doc.configurations ?? []).map((c) => c.name));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base} (${i})`)) return `${base} (${i})`;
}

export function renameConfig(doc: ProjectDoc, from: string, to: string): boolean {
  const name = to.trim();
  if (!name || (name !== from && (doc.configurations ?? []).some((c) => c.name === name))) return false;
  edit(doc, from, (c) => ({ ...c, name }));
  if (doc.activeConfig === from) doc.activeConfig = name;
  return true;
}

export function deleteConfig(doc: ProjectDoc, name: string): void {
  edit(doc, name, () => null);
}

/** A copy under a new name, after it. */
export function duplicateConfig(doc: ProjectDoc, name: string): string | null {
  const list = doc.configurations ?? [];
  const i = list.findIndex((c) => c.name === name);
  if (i < 0) return null;
  const copy = { ...structuredClone(list[i]), name: freeConfigName(doc, name) };
  doc.configurations = [...list.slice(0, i + 1), copy, ...list.slice(i + 1)];
  return copy.name;
}

/** One variable's value in a configuration ("" or the project's own: taken out, the project's value is used). */
export function setConfigValue(doc: ProjectDoc, name: string, variable: string, expr: string): void {
  edit(doc, name, (c) => {
    const values = { ...c.values };
    if (expr.trim()) values[variable] = expr.trim();
    else delete values[variable];
    return { ...c, values };
  });
}

/** One step on or off in a configuration (a step it did not know yet joins it). */
export function setConfigStep(doc: ProjectDoc, name: string, step: string, off: boolean): void {
  edit(doc, name, (c) => ({ ...c, steps: c.steps.includes(step) ? c.steps : [...c.steps, step], off: off ? [...new Set([...c.off, step])] : c.off.filter((x) => x !== step) }));
}

/** Moved one place earlier in the list. */
export function moveConfig(doc: ProjectDoc, name: string): void {
  const list = [...(doc.configurations ?? [])];
  const i = list.findIndex((c) => c.name === name);
  if (i <= 0) return;
  [list[i - 1], list[i]] = [list[i], list[i - 1]];
  doc.configurations = list;
}

/** A table of the configurations as CSV: a row each, a column for each variable. */
export function configCsv(doc: ProjectDoc): string {
  const list = doc.configurations ?? [];
  const vars = doc.variables.map((v) => v.name);
  const q = (s: string) => (/[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const steps = new Map(doc.features.map((f) => [f.id, f.name]));
  const rows = [["Configuration", ...vars, "Steps off"], ...list.map((c) => [c.name, ...vars.map((v) => c.values[v] ?? doc.variables.find((x) => x.name === v)?.expr ?? ""), c.off.map((id) => steps.get(id) ?? id).join(" | ")])];
  return rows.map((r) => r.map(q).join(",")).join("\n") + "\n";
}
