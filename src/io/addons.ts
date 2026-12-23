// Add-ons: packs of commands and parts, put on this device by the person (a file they picked - the app fetches
// nothing). A pack is a ZIP with a pack.json:
//
//   { "name": "Shelf fittings", "version": "1.0", "author": "…", "about": "…",
//     "commands": [{ "name": "Shelf bracket", "sub": "an L bracket with two holes", "script": "bracket.js" }],
//     "parts":    [{ "name": "Pin Ø8", "project": "pin8.super" }],
//     "importers": [{ "name": "Triangle files", "ext": ["tri"], "gives": "stl", "wasm": "tri.wasm" }] }
//
// A command is a script (src/scripting/script.ts): it runs in a worker of its own, cannot touch the page or the
// network, and only describes steps - added to History together, one Undo takes them back. A part is a project,
// inserted as Insert › Project does. An importer reads another kind of file (Insert › File then takes it): a
// WebAssembly module that may ask for nothing (io/wasmImport.ts). A single .js file is a pack of one command; a
// single .super file, of one part.

import { parseProject } from "../doc/store";
import { unzip } from "./formats";
import { checkImporter, type AddonImporter, type Gives } from "./wasmImport";
import { checkPack } from "./signing";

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
  /** Readers of other kinds of file (packs installed before these came have none). */
  importers?: AddonImporter[];
  /** Who signed it (its pack.sig checked when it was installed); none: not signed (or installed before signing came). */
  signed?: { by: string; at: string; fingerprint: string };
}

/** Kinds of file the app reads itself: an importer can't take one of these over. */
const OWN_EXT = new Set(["step", "stp", "stl", "obj", "3mf", "glb", "gltf", "brep", "brp", "fcstd", "f3d", "f3z", "ifc", "dxf", "svg", "dwg", "kicad_pcb", "3dm", "super", "tessel", "png", "jpg", "jpeg", "x_b", "x_t", "xmt_bin", "xmt_txt", "sldprt", "sldasm", "ipt", "iam", "zip", "shapr", "prt", "par", "psm", "jt", "rvt", "rfa", "rte", "rft"]);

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
  // Signed (a pack.sig): checked first - a pack changed after signing is not installed at all.
  const sig = await checkPack(files);
  if (sig.state === "bad") throw new Error(sig.why);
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
  const importers = list(m.importers).map((c, i): AddonImporter => {
    const n = text(c.name, 80) ?? `Importer ${i + 1}`;
    const exts = (Array.isArray(c.ext) ? c.ext : [c.ext]).filter((x): x is string => typeof x === "string").map((x) => x.replace(/^\./, "").toLowerCase());
    if (!exts.length || exts.some((x) => !/^[a-z0-9_]{1,12}$/.test(x))) throw new Error(`${n}: "ext" must name the kinds of file it reads (letters and digits)`);
    const own = exts.filter((x) => OWN_EXT.has(x));
    if (own.length) throw new Error(`${n}: the app reads .${own.join(", .")} itself`);
    const gives = c.gives as Gives;
    if (gives !== "stl" && gives !== "obj" && gives !== "step") throw new Error(`${n}: "gives" must be stl, obj or step`);
    if (typeof c.wasm !== "string" || !c.wasm) throw new Error(`${n}: no file named`);
    const wasm = files.get(root + c.wasm.replace(/^\.?\//, ""));
    if (!wasm) throw new Error(`${n}: ${c.wasm} is not in the pack`);
    const why = checkImporter(wasm);
    if (why) throw new Error(`${n}: ${why}`);
    return { id: String(i + 1), name: n, ext: exts, gives, wasm };
  });
  if (!commands.length && !parts.length && !importers.length) throw new Error("the pack has no commands, parts or importers");
  return { id: slug(packName), name: packName, version: text(m.version, 20), author: text(m.author, 80), about: text(m.about, 400), commands, parts, ...(importers.length ? { importers } : {}), ...(sig.state === "good" ? { signed: { by: sig.by, at: sig.at, fingerprint: sig.fingerprint } } : {}) };
}

// ------------------------------------------------------------------ a catalogue of packs (a list at an address)

/**
 * A catalogue: a JSON list of packs at an address the person typed - read only when they ask, each pack fetched only
 * when they pick it (and agree). Its form:
 *
 *   { "name": "Shelf parts", "packs": [{ "name": "Fittings", "version": "1.2", "author": "…", "about": "…",
 *       "file": "fittings.signed.zip", "sha256": "…(optional)" }] }
 *
 * "file" is a ZIP (a pack), relative to the catalogue's address or a full https address.
 */
export interface CatalogEntry {
  name: string;
  version?: string;
  author?: string;
  about?: string;
  /** The pack's full address. */
  url: string;
  sha256?: string;
}
export interface Catalog {
  name: string;
  packs: CatalogEntry[];
}

/** A catalogue's text read (from `base`, its own address): what is wrong said in words. */
export function parseCatalog(json: string, base: string): Catalog {
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(json);
  } catch {
    throw new Error("the catalogue is not valid JSON");
  }
  if (!m || typeof m !== "object" || !Array.isArray(m.packs)) throw new Error("the catalogue has no list of packs");
  const packs: CatalogEntry[] = [];
  for (const raw of m.packs as unknown[]) {
    if (!raw || typeof raw !== "object") continue;
    const e = raw as Record<string, unknown>;
    const name = text(e.name, 80);
    const file = text(e.file, 500);
    if (!name || !file) continue;
    let url: URL;
    try {
      url = new URL(file, base);
    } catch {
      continue;
    }
    // (Only web addresses: no file:, data: or javascript: from a list someone else wrote.)
    if (url.protocol !== "https:" && url.protocol !== "http:") continue;
    const sha = typeof e.sha256 === "string" && /^[0-9a-f]{64}$/i.test(e.sha256) ? e.sha256.toLowerCase() : undefined;
    packs.push({ name, version: text(e.version, 20), author: text(e.author, 80), about: text(e.about, 400), url: url.href, ...(sha ? { sha256: sha } : {}) });
  }
  if (!packs.length) throw new Error("the catalogue lists no packs");
  return { name: text(m.name, 80) ?? new URL(base).host, packs };
}

/** A pack fetched from a catalogue entry: checked against its SHA-256 (when the catalogue gives one), then read. */
export async function packFromCatalog(e: CatalogEntry, get: (url: string) => Promise<Uint8Array>): Promise<AddonPack> {
  const bytes = await get(e.url);
  if (e.sha256) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>));
    const hex = [...h].map((x) => x.toString(16).padStart(2, "0")).join("");
    if (hex !== e.sha256) throw new Error("the downloaded pack is not the one the catalogue lists (its SHA-256 differs)");
  }
  return parsePack(e.url.replace(/[?#].*$/, "").replace(/^.*\//, "") || "pack.zip", bytes);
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

/** The installed importer for a kind of file (the first pack's, by name), or none. */
export async function importerFor(ext: string): Promise<{ pack: AddonPack; imp: AddonImporter } | null> {
  if (typeof indexedDB === "undefined") return null;
  try {
    for (const pack of await installedPacks()) for (const imp of pack.importers ?? []) if (imp.ext.includes(ext)) return { pack, imp };
  } catch {
    /* (no storage: no packs) */
  }
  return null;
}

/** The kinds of file installed importers read (for the file picker), as ".a,.b". */
export async function importerExts(): Promise<string> {
  if (typeof indexedDB === "undefined") return "";
  try {
    return [...new Set((await installedPacks()).flatMap((p) => (p.importers ?? []).flatMap((i) => i.ext)))].map((x) => `.${x}`).join(",");
  } catch {
    return "";
  }
}
