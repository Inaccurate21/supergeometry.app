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
