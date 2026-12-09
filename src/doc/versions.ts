// Named versions of a project ("Before the holes", "Sent to the printer"): the whole document as it was, kept on
// this device beside the project, to go back to, open as a copy, or see what has changed since. (Undo forgets when
// the project closes; these stay till they are deleted.)

import type { Feature, ProjectDoc } from "./types";
import { idbDel, idbGet, idbSet } from "./store";

export interface VersionEntry {
  id: string;
  name: string;
  note?: string;
  /** When it was kept (ms). */
  time: number;
  /** How many steps it had, and how big its document is (characters). */
  steps: number;
  size: number;
  thumb?: string;
}

const indexKey = (project: string) => `versions:${project}`;
const docKey = (project: string, id: string) => `version:${project}:${id}`;

export async function listVersions(project: string): Promise<VersionEntry[]> {
  try {
    const list = JSON.parse((await idbGet(indexKey(project))) ?? "[]") as VersionEntry[];
    return Array.isArray(list) ? list.sort((a, b) => b.time - a.time) : [];
  } catch {
    return [];
  }
}

/** Keep the document as a version named `name`. False: the device's storage would not take it. */
export async function saveVersion(project: string, name: string, doc: ProjectDoc, note?: string, thumb?: string): Promise<VersionEntry | null> {
  const id = `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const text = JSON.stringify(doc);
  if (!(await idbSet(docKey(project, id), text))) return null;
  const entry: VersionEntry = { id, name: name.trim() || "Version", ...(note?.trim() ? { note: note.trim() } : {}), time: Date.now(), steps: doc.features.length, size: text.length, ...(thumb ? { thumb } : {}) };
  const list = await listVersions(project);
  if (!(await idbSet(indexKey(project), JSON.stringify([entry, ...list])))) {
    await idbDel(docKey(project, id));
    return null;
  }
  return entry;
}

export function versionText(project: string, id: string): Promise<string | null> {
  return idbGet(docKey(project, id));
}

export async function renameVersion(project: string, id: string, name: string, note?: string): Promise<void> {
  const list = await listVersions(project);
  await idbSet(indexKey(project), JSON.stringify(list.map((v) => (v.id === id ? { ...v, name: name.trim() || v.name, note: note?.trim() || undefined } : v))));
}

export async function deleteVersion(project: string, id: string): Promise<void> {
  const list = await listVersions(project);
  await idbSet(indexKey(project), JSON.stringify(list.filter((v) => v.id !== id)));
  await idbDel(docKey(project, id));
}

/** A project's versions copied to another (Save as… keeps them with the copy). */
export async function copyVersions(from: string, to: string): Promise<void> {
  const list = await listVersions(from);
  if (!list.length) return;
  for (const v of list) {
    const t = await versionText(from, v.id);
    if (t) await idbSet(docKey(to, v.id), t);
  }
  await idbSet(indexKey(to), JSON.stringify(list));
}

export interface VersionChanges {
  added: string[];
  removed: string[];
  changed: string[];
  /** Variables whose value differs (name: then → now). */
  variables: string[];
}

/** What is different from `then` to `now`: steps added, taken out, changed (by their names), and variables. */
export function versionChanges(then: ProjectDoc, now: ProjectDoc): VersionChanges {
  const strip = (f: Feature) => {
    const { name: _n, ...rest } = f as Feature & { name: string };
    return JSON.stringify(rest);
  };
  const before = new Map(then.features.map((f) => [f.id, f]));
  const after = new Map(now.features.map((f) => [f.id, f]));
  const added = now.features.filter((f) => !before.has(f.id)).map((f) => f.name);
  const removed = then.features.filter((f) => !after.has(f.id)).map((f) => f.name);
  const changed = now.features.filter((f) => before.has(f.id) && strip(before.get(f.id)!) !== strip(f)).map((f) => f.name);
  const vars = (d: ProjectDoc) => new Map((d.variables ?? []).map((v) => [v.name, v.expr]));
  const va = vars(then);
  const vb = vars(now);
  const variables: string[] = [];
  for (const [k, v] of vb) if (va.get(k) !== v) variables.push(`${k}: ${va.get(k) ?? "—"} → ${v}`);
  for (const [k, v] of va) if (!vb.has(k)) variables.push(`${k}: ${v} → —`);
  return { added, removed, changed, variables };
}
