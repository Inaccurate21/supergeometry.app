// File → Save: a project that has a file of its own - saved with Save as…, or opened from one - is written over that
// same file, with no question. Asked for: "when a project has been saved somewhere, a Save button that just writes
// over it". Each project (each tab) remembers its own file:
// - in a browser with the system's file windows (Chrome, Edge): the file's handle, kept in this device's database
//   (the browser asks once, after a restart, whether the app may write to it again);
// - in the Android app: the document the system's "Save as" gave it (the app keeps its right to write there).
// Without one, Save is Save as…

import { tr } from "../i18n";
import { plainDownload } from "./save";

/** The browser's handle on a file (File System Access), as far as it is used here. */
export interface FileHandle {
  kind: "file";
  name: string;
  createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void> }>;
  queryPermission?(o: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission?(o: { mode: "readwrite" }): Promise<PermissionState>;
}

/** Where a project is saved: a browser's file, or an Android document. */
export type SaveTarget = { handle: FileHandle; name: string } | { uri: string; name: string };

interface Native {
  saveFile(name: string, mime: string, base64: string): void;
  /** Writes over a document saved before; false: it could not (moved, deleted, its right to write gone). */
  writeTo?(uri: string, base64: string): boolean;
}
const native = (): Native | undefined => (window as unknown as { SGAndroid?: Native }).SGAndroid;

/** A file opened from the system (Open file…, the launch queue): its handle, to save over it. */
export const fileHandles = new WeakMap<File, FileHandle>();

const targets = new Map<string, SaveTarget>();
const URIS = "sg.saveUris";
const DB = "sg-save-targets";

function idb(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("h");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}
async function idbDo<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const db = await idb();
    return await new Promise<T>((ok, fail) => {
      const r = f(db.transaction("h", mode).objectStore("h"));
      r.onsuccess = () => ok(r.result);
      r.onerror = () => fail(r.error);
    });
  } catch {
    return undefined;
  }
}

function uris(): Record<string, { uri: string; name: string }> {
  try {
    return JSON.parse(localStorage.getItem(URIS) || "{}");
  } catch {
    return {};
  }
}

/** The file a project is saved in (null: none yet). */
export async function targetOf(id: string | null): Promise<SaveTarget | null> {
  if (!id) return null;
  const known = targets.get(id);
  if (known) return known;
  const u = uris()[id];
  if (u && native()?.writeTo) return (targets.set(id, u), u);
  const h = await idbDo<FileHandle>("readonly", (s) => s.get(id));
  if (h && typeof h.createWritable === "function") {
    const t = { handle: h, name: h.name };
    targets.set(id, t);
    return t;
  }
  return null;
}

/** The project saved in this file from now on. */
export function linkTarget(id: string, t: SaveTarget): void {
  targets.set(id, t);
  if ("uri" in t) {
    const all = uris();
    all[id] = { uri: t.uri, name: t.name };
    try {
      localStorage.setItem(URIS, JSON.stringify(all));
    } catch {
      /* (kept for this run only) */
    }
  } else void idbDo("readwrite", (s) => s.put(t.handle, id));
}

/** A project closed for good (deleted): its file is forgotten (the file itself stays). */
export function forgetTarget(id: string): void {
  targets.delete(id);
  const all = uris();
  if (all[id]) {
    delete all[id];
    try {
      localStorage.setItem(URIS, JSON.stringify(all));
    } catch {
      /* */
    }
  }
  void idbDo("readwrite", (s) => s.delete(id));
}

async function base64(blob: Blob): Promise<string> {
  return new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => fail(r.error);
    r.readAsDataURL(blob);
  });
}

/** Written over the project's file: true. False: it could not be (the caller asks where, as Save as…). */
export async function writeTarget(t: SaveTarget, blob: Blob): Promise<boolean> {
  try {
    if ("uri" in t) return !!native()?.writeTo?.(t.uri, await base64(blob));
    const h = t.handle;
    if (h.queryPermission && (await h.queryPermission({ mode: "readwrite" })) !== "granted") {
      if (!h.requestPermission || (await h.requestPermission({ mode: "readwrite" })) !== "granted") return false;
    }
    const w = await h.createWritable();
    await w.write(blob);
    await w.close();
    return true;
  } catch {
    return false;
  }
}

type Picker = (o: { suggestedName: string; types?: { description: string; accept: Record<string, string[]> }[] }) => Promise<FileHandle>;

/**
 * Save as…: the system asks where; the project is saved there and Save writes over it from then on. Resolves with
 * the file's name (null: not saved, or saved without a way back to it - a plain download).
 */
export async function saveAsTarget(id: string, blob: Blob, name: string): Promise<string | null> {
  const n = native();
  if (n) {
    // (The app's "Save as" window answers on its own: sgSavedAt below.)
    pendingId = id;
    n.saveFile(name, "application/json", await base64(blob));
    return null;
  }
  const picker = (window as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker;
  if (typeof picker !== "function") {
    plainDownload(blob, name);
    return null;
  }
  let h: FileHandle;
  try {
    h = await picker.call(window, { suggestedName: name, types: [{ description: tr("superGeometry project"), accept: { "application/json": [".super"] } }] });
  } catch (err) {
    const why = (err as Error)?.name;
    if (why === "AbortError") return null;
    plainDownload(blob, name);
    return null;
  }
  const t = { handle: h, name: h.name };
  if (!(await writeTarget(t, blob))) {
    plainDownload(blob, name);
    return null;
  }
  linkTarget(id, t);
  return h.name;
}

let pendingId: string | null = null;
/** Told when the Android app's "Save as" saved a project (its document, and the name it was given). */
let onSaved: ((id: string, name: string) => void) | null = null;
export function whenSavedNatively(f: (id: string, name: string) => void): void {
  onSaved = f;
}
(window as unknown as { sgSavedAt?: (uri: string, name: string) => void }).sgSavedAt = (uri, name) => {
  const id = pendingId;
  pendingId = null;
  if (!id || !/\.super$/i.test(name)) return;
  linkTarget(id, { uri, name });
  onSaved?.(id, name);
};
