// Add-ons: packs of commands and parts, put on this device by the person (a file they picked - the app fetches
// nothing). A pack is a ZIP with a pack.json:
//
//   { "name": "Shelf fittings", "version": "1.0", "author": "…", "about": "…",
//     "commands": [{ "name": "Shelf bracket", "sub": "an L bracket with two holes", "script": "bracket.js" }],
//     "parts":    [{ "name": "Pin Ø8", "project": "pin8.super" }] }
//
// A command is a script (src/scripting/script.ts): it runs in a worker of its own, cannot touch the page or the
// network, and only describes steps - added to History together, one Undo takes them back. A part is a project,
// inserted as Insert › Project does. A single .js file is a pack of one command; a single .super file, of one part.

import { parseProject } from "../doc/store";
import { unzip } from "./formats";

export interface AddonCommand {
  id: string;
  name: string;
  sub?: string;
  code: string;
}
export interface AddonPart {
  id: string;
  name: string;
  /** The project, as its file holds it (JSON). */
  project: string;
}
export interface AddonPack {
  id: string;
  name: string;
  version?: string;
  author?: string;
  about?: string;
  commands: AddonCommand[];
  parts: AddonPart[];
}

/** Most a pack may hold (bytes, all files together) - a part library, not a disk image. */
export const PACK_MAX = 50 * 1024 * 1024;

const slug = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "pack";
const text = (v: unknown, max = 200): string | undefined => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const bare = (file: string) => file.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "");

/** A project's text checked (a part that will not open is said now, not when inserted). */
function project(name: string, json: string): string {
  try {
    const doc = parseProject(json);
    if (!doc.features.length) throw new Error("no steps in it");
  } catch (e) {
    throw new Error(`${name}: ${(e as Error).message}`);
  }
  return json;
}

/** A pack from a file the person picked: a ZIP with pack.json, a single script (.js) or a single project (.super). */
export async function parsePack(fileName: string, bytes: Uint8Array): Promise<AddonPack> {
  if (bytes.length > PACK_MAX) throw new Error("the pack is too large");
  const dec = new TextDecoder();
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  const name = bare(fileName);
  if (ext === "js") {
    const code = dec.decode(bytes);
    return { id: slug(name), name, commands: [{ id: "1", name, code }], parts: [] };
  }
  if (ext === "super" || ext === "json")
    return { id: slug(name), name, commands: [], parts: [{ id: "1", name, project: project(name, dec.decode(bytes)) }] };
  const files = await unzip(bytes);
  // (pack.json at the top, or in the one folder the ZIP was made of.)
  const top = [...files.keys()].find((k) => /(^|\/)pack\.json$/i.test(k) && k.split("/").length <= 2);
  if (!top) throw new Error("no pack.json in it");
  const root = top.slice(0, top.length - "pack.json".length);
  const read = (f: unknown, what: string): string => {
    if (typeof f !== "string" || !f) throw new Error(`${what}: no file named`);
    const b = files.get(root + f.replace(/^\.?\//, ""));
    if (!b) throw new Error(`${what}: ${f} is not in the pack`);
    return dec.decode(b);
  };
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(dec.decode(files.get(top)!));
  } catch {
    throw new Error("pack.json is not valid JSON");
  }
  const packName = text(m.name, 80);
  if (!packName) throw new Error("pack.json has no name");
  const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
  const commands = list(m.commands).map((c, i) => {
    const n = text(c.name, 80) ?? `Command ${i + 1}`;
    return { id: String(i + 1), name: n, sub: text(c.sub, 160), code: read(c.script, n) };
  });
  const parts = list(m.parts).map((p, i) => {
    const n = text(p.name, 80) ?? `Part ${i + 1}`;
    return { id: String(i + 1), name: n, project: project(n, read(p.project, n)) };
  });
  if (!commands.length && !parts.length) throw new Error("the pack has no commands and no parts");
  return { id: slug(packName), name: packName, version: text(m.version, 20), author: text(m.author, 80), about: text(m.about, 400), commands, parts };
}

// ------------------------------------------------------------------ kept on this device (IndexedDB)

const DB = "sg-addons";
const STORE = "packs";

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const q = run(d.transaction(STORE, mode).objectStore(STORE));
    q.onsuccess = () => (resolve(q.result), d.close());
    q.onerror = () => (reject(q.error), d.close());
  });
}

export const installedPacks = async (): Promise<AddonPack[]> => ((await tx("readonly", (s) => s.getAll())) as AddonPack[]).sort((a, b) => a.name.localeCompare(b.name));
/** Kept (a pack of the same name is replaced: a newer version of it). */
export const installPack = (p: AddonPack): Promise<unknown> => tx("readwrite", (s) => s.put(p));
export const removePack = (id: string): Promise<unknown> => tx("readwrite", (s) => s.delete(id));
