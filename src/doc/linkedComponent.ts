// Linked components: a project of the list inserted into this one, its steps kept apart (one folder, one History
// group) and brought up to date when that project changes - its steps taken out and put in again where they were,
// under the same ids, so what this project built on them (a hole in its bracket, a joint) holds.

import type { ProjectDoc } from "./types";
import { insertProjectInto, type Inserted } from "./insertProject";

/** A folder and the folders inside it (and theirs). */
function folderTree(doc: ProjectDoc, id: string): Set<string> {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of doc.folders ?? []) if (f.parent && out.has(f.parent) && !out.has(f.id)) (out.add(f.id), (grew = true));
  }
  return out;
}

/** Inserted as a linked component: as insertProjectInto, the folder marked with where it is from. */
export function insertLinked(doc: ProjectDoc, theirs: ProjectDoc, name: string, project: string, modified: number, newId: (type: string) => string): Inserted {
  const made = insertProjectInto(doc, theirs, name, newId);
  doc.folders = (doc.folders ?? []).map((f) => (f.id === made.folder ? { ...f, component: true, link: { project, modified, ids: made.map } } : f));
  return made;
}

/**
 * The linked component in folder `folderId` brought up to date with `theirs` (saved at `modified`): its steps out,
 * the new ones in at the same place, under the ids they had (steps new there get new ids; steps gone there go).
 * Returns the steps that went (what was built on them now has nothing to stand on), or null: no such link.
 */
export function updateLinked(doc: ProjectDoc, folderId: string, theirs: ProjectDoc, modified: number, newId: (type: string) => string): { gone: string[] } | null {
  const folder = (doc.folders ?? []).find((f) => f.id === folderId);
  if (!folder?.link) return null;
  const link = folder.link;
  const old = new Set(Object.values(link.ids));
  const at = doc.features.findIndex((f) => old.has(f.id));
  const kept = new Set(theirs.features.map((f) => f.id));
  const gone = Object.entries(link.ids).filter(([src]) => !kept.has(src)).map(([, mine]) => mine);
  // Out: its steps, its History groups' entries, its folders.
  doc.features = doc.features.filter((f) => !old.has(f.id));
  doc.historyGroups = (doc.historyGroups ?? []).map((g) => ({ ...g, steps: g.steps.filter((id) => !old.has(id)) })).filter((g) => g.steps.length);
  const tree = folderTree(doc, folderId);
  const parent = folder.parent;
  doc.folders = (doc.folders ?? []).filter((f) => !tree.has(f.id));
  // In again, where they were.
  const made = insertProjectInto(doc, theirs, folder.name, newId, { ids: link.ids, at: at < 0 ? undefined : at });
  doc.folders = doc.folders.map((f) => (f.id === made.folder ? { ...f, name: folder.name, component: true, ...(parent ? { parent } : {}), link: { project: link.project, modified, ids: made.map } } : f));
  return { gone };
}

/** The linked components whose project was saved since they were brought in (by the list's dates). */
export function staleLinks(doc: ProjectDoc, saved: ReadonlyMap<string, number>): { folder: string; name: string; project: string }[] {
  return (doc.folders ?? []).flatMap((f) => {
    const when = f.link ? saved.get(f.link.project) : undefined;
    return f.link && when !== undefined && when > f.link.modified ? [{ folder: f.id, name: f.name, project: f.link.project }] : [];
  });
}

/** The link of the linked component in folder `folderId` let go: its steps stay as this project's own (a plain component). */
export function breakLink(doc: ProjectDoc, folderId: string): boolean {
  const f = (doc.folders ?? []).find((x) => x.id === folderId);
  if (!f?.link) return false;
  doc.folders = (doc.folders ?? []).map((x) => {
    if (x.id !== folderId) return x;
    const { link: _gone, ...rest } = x;
    return rest;
  });
  return true;
}
