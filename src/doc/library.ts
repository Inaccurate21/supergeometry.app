// The projects kept on this device (File → Open shows them). Each one is its
// whole document, saved as it's worked on, with a small picture of it. They
// live in the browser's storage for this site: More → Update leaves
// them alone; clearing the site's data in the browser's settings removes them.

import { idbDel, idbGet, idbSet, idbUpdate } from "./store";
import { forgetBuilt } from "./built";

export interface LibraryEntry {
  id: string;
  name: string;
  /** When it was last saved (ms). */
  modified: number;
  /** A small JPEG of the view (data URL). */
  thumb?: string;
  /** How big its saved document is (characters). */
  size: number;
}

const INDEX = "library";
const CURRENT = "library-current";
const docKey = (id: string) => `project:${id}`;

export function newProjectId(): string {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** The projects, newest first. */
export async function libraryEntries(): Promise<LibraryEntry[]> {
  return readIndex(await idbGet(INDEX));
}
function readIndex(text: string | null): LibraryEntry[] {
  try {
    const list = JSON.parse(text ?? "[]") as LibraryEntry[];
    return Array.isArray(list) ? list.sort((a, b) => b.modified - a.modified) : [];
  } catch {
    return [];
  }
}

/**
 * The index is read, changed and written back one change at a time, in one write: two tabs that changed it at the
 * same moment (a project deleted in one while another was kept in the other, or both tabs put away as the browser
 * closed) each wrote back the list as they had read it, and one change was lost - a new project left off the list, a
 * deleted one back on it with nothing behind it.
 */
let queue: Promise<unknown> = Promise.resolve();
function editIndex(fn: (list: LibraryEntry[]) => LibraryEntry[]): Promise<boolean> {
  const run = queue.then(() => idbUpdate(INDEX, (text) => JSON.stringify(fn(readIndex(text)))));
  queue = run.catch(() => undefined);
  return run;
}

/** Which project is open (its autosave is its newest state). */
export async function currentProjectId(): Promise<string | null> {
  return idbGet(CURRENT);
}
export function setCurrentProject(id: string): Promise<boolean> {
  return idbSet(CURRENT, id);
}

/**
 * Keep a project (its document as text; a new picture, or the one it had). False: its text could not be written (the
 * device's storage full), and the list is left as it was. (It said the copy was new: the project's newest work, in
 * the autosave, was then taken as kept and written over.)
 */
export async function keepProject(id: string, name: string, text: string, thumb?: string): Promise<boolean> {
  if (!(await idbSet(docKey(id), text))) return false;
  const listed = await editIndex((list) => {
    const was = list.find((e) => e.id === id);
    const entry: LibraryEntry = { id, name, modified: Date.now(), thumb: thumb ?? was?.thumb, size: text.length };
    return [entry, ...list.filter((e) => e.id !== id)];
  });
  // (The list could not be written, its new picture too big for what is left: a project not on it yet is not kept,
  // as far as File → Open shows.)
  if (!listed && !(await libraryEntries()).some((e) => e.id === id)) return false;
  askToKeepStorage();
  return true;
}

export function projectText(id: string): Promise<string | null> {
  return idbGet(docKey(id));
}

/** A kept project's new name (in its document too). Its place in the list stays. */
export async function renameProject(id: string, name: string): Promise<void> {
  const text = await idbGet(docKey(id));
  if (text) {
    try {
      const doc = JSON.parse(text);
      doc.name = name;
      await idbSet(docKey(id), JSON.stringify(doc));
    } catch {
      // unreadable: the list's name still changes
    }
  }
  await editIndex((list) => list.map((e) => (e.id === id ? { ...e, name } : e)));
}

export async function forgetProject(id: string): Promise<void> {
  await editIndex((list) => list.filter((e) => e.id !== id));
  await idbDel(docKey(id));
  await forgetBuilt(id);
}

/**
 * Ask the browser to keep this site's storage (it may otherwise clear it when
 * the device runs low, or - Safari - after weeks without a visit). Asked once
 * a visit; browsers decide by themselves (an installed app usually gets it).
 */
let asked = false;
function askToKeepStorage(): void {
  if (asked) return;
  asked = true;
  try {
    void navigator.storage?.persist?.();
  } catch {
    // not offered here
  }
}
