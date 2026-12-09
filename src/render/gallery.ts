// Render's gallery: the pictures made of a project, kept on this device beside it (IndexedDB) until deleted - to look
// at again, compare, save one or many at once.

import { idbDel, idbGet, idbSet } from "../doc/store";

export interface GalleryEntry {
  id: string;
  name: string;
  /** The shot it was taken from (or "View"). */
  shot: string;
  time: number;
  width: number;
  height: number;
  /** Its file type ("image/png"…). */
  mime: string;
  /** A small copy for the list (a data URL). */
  thumb: string;
  /** How it was made, in a few words ("Good · Studio · 50 mm"). */
  how?: string;
}

/** At most this many pictures a project (the oldest go first). */
export const GALLERY_MAX = 80;

const indexKey = (project: string) => `renders:${project}`;
const picKey = (project: string, id: string) => `render:${project}:${id}`;

export async function listRenders(project: string): Promise<GalleryEntry[]> {
  try {
    const list = JSON.parse((await idbGet(indexKey(project))) ?? "[]") as GalleryEntry[];
    return Array.isArray(list) ? list.sort((a, b) => b.time - a.time) : [];
  } catch {
    return [];
  }
}

/** The picture itself (a data URL), or null. */
export function renderData(project: string, id: string): Promise<string | null> {
  return idbGet(picKey(project, id));
}

/** Keep a picture; the oldest go over the limit. Null: the device's storage would not take it. */
export async function keepRender(project: string, entry: Omit<GalleryEntry, "id" | "time">, dataUrl: string): Promise<GalleryEntry | null> {
  const id = `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  if (!(await idbSet(picKey(project, id), dataUrl))) return null;
  const e: GalleryEntry = { ...entry, id, time: Date.now() };
  const list = [e, ...(await listRenders(project))];
  const over = list.slice(GALLERY_MAX);
  if (!(await idbSet(indexKey(project), JSON.stringify(list.slice(0, GALLERY_MAX))))) {
    await idbDel(picKey(project, id));
    return null;
  }
  for (const o of over) await idbDel(picKey(project, o.id));
  return e;
}

export async function deleteRenders(project: string, ids: string[]): Promise<void> {
  const gone = new Set(ids);
  const list = await listRenders(project);
  await idbSet(indexKey(project), JSON.stringify(list.filter((e) => !gone.has(e.id))));
  for (const id of ids) await idbDel(picKey(project, id));
}

export async function renameRender(project: string, id: string, name: string): Promise<void> {
  const list = await listRenders(project);
  const e = list.find((x) => x.id === id);
  if (!e || !name.trim()) return;
  e.name = name.trim();
  await idbSet(indexKey(project), JSON.stringify(list));
}
