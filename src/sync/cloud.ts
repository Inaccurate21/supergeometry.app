// The way to the site's sync function (netlify/functions/sync.mjs) and the locks on what goes through it.
//
// Nothing is sent as it is: a project is packed (gzip) and sealed (AES-GCM) here, with a key made from a secret only
// the paired devices know (it is in the QR code, or comes by the code typed). The function keeps bytes it cannot
// read, in a "space" named by another hash of that secret.

import { gunzipSync, gzipSync } from "fflate";

/** The site the function runs on (the app itself, when it is opened from there). */
const SITE = "https://exquisite-eclair-ef47bf.netlify.app";
const PIECE = 4 * 1024 * 1024;

function endpoint(): string {
  // (Another server, for trying it out: set by hand in the browser's console.)
  try {
    const own = localStorage.getItem("sg.syncServer");
    if (own) return own;
  } catch {
    /* (none) */
  }
  const here = location.origin === SITE || location.hostname.endsWith("--exquisite-eclair-ef47bf.netlify.app");
  return `${here ? "" : SITE}/.netlify/functions/sync`;
}

/** The address a QR code points to (the app, with what follows # for it to read). */
export function siteLink(hash: string): string {
  return `${SITE}/#${hash}`;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

async function sha256(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
}
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");

export function b64url(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function unb64url(s: string): Uint8Array {
  const t = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(t, (c) => c.charCodeAt(0));
}

/** A fingerprint of a project's text: what was synced, against what it is now. */
export async function fingerprint(text: string): Promise<string> {
  return hex(await sha256(text)).slice(0, 32);
}

/** A secret's lock: the space it names (all the server sees) and the key that seals what is in it. */
export interface Lock {
  space: string;
  key: CryptoKey;
}

export async function lockOf(secret: string): Promise<Lock> {
  const space = hex(await sha256(`sg-space:${secret}`));
  const raw = await sha256(`sg-key:${secret}`);
  const key = await crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
  return { space, key };
}

export function randomSecret(bytes = 18): string {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** A code to type: 8 letters and digits that cannot be misread (no 0/O, 1/I/L). */
const CODE_CHARS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export function randomCode(): string {
  const r = crypto.getRandomValues(new Uint8Array(8));
  return [...r].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join("");
}
export function cleanCode(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

async function seal(lock: Lock, plain: Uint8Array): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, lock.key, plain as BufferSource));
  const out = new Uint8Array(1 + iv.length + ct.length);
  out[0] = 1;
  out.set(iv, 1);
  out.set(ct, 13);
  return out;
}
async function unseal(lock: Lock, sealed: Uint8Array): Promise<Uint8Array> {
  if (sealed[0] !== 1) throw new Error("Unknown format");
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: sealed.subarray(1, 13) as BufferSource }, lock.key, sealed.subarray(13) as BufferSource));
}

/** A thing sealed whole (a project, a pairing's secret): JSON, packed and sealed. */
export async function pack(lock: Lock, v: unknown): Promise<Uint8Array> {
  return seal(lock, gzipSync(enc.encode(JSON.stringify(v)), { level: 6 }));
}
export async function unpack<T>(lock: Lock, b: Uint8Array): Promise<T> {
  return JSON.parse(dec.decode(gunzipSync(await unseal(lock, b)))) as T;
}
/** A small thing sealed for the server's list (a project's name): text, at most a few hundred characters. */
export async function sealMeta(lock: Lock, v: unknown): Promise<string> {
  return b64url(await seal(lock, enc.encode(JSON.stringify(v))));
}
export async function openMeta<T>(lock: Lock, s: string): Promise<T | null> {
  try {
    return JSON.parse(dec.decode(await unseal(lock, unb64url(s)))) as T;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- the function

export interface RemoteEntry {
  id: string;
  rev: number;
  at: number;
  size: number;
  meta: string;
}

async function call(q: Record<string, string | number>, init?: RequestInit): Promise<Response> {
  const url = `${endpoint()}?${new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)]))}`;
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", ...init });
  } catch {
    throw new Error("No connection to the sync server");
  }
  return res;
}

export async function list(space: string): Promise<RemoteEntry[]> {
  const res = await call({ op: "list", space });
  if (!res.ok) throw new Error(`Sync server: ${res.status}`);
  return (await res.json()) as RemoteEntry[];
}

/** A blob (null: not there, or its time is up). */
export async function fetchBlob(space: string, id: string): Promise<{ bytes: Uint8Array; rev: number } | null> {
  const first = await call({ op: "get", space, id, n: 0 });
  if (first.status === 404) return null;
  if (!first.ok) throw new Error(`Sync server: ${first.status}`);
  const size = Number(first.headers.get("x-size"));
  const pieces = Number(first.headers.get("x-pieces")) || 1;
  const rev = Number(first.headers.get("x-rev"));
  const out = new Uint8Array(size);
  out.set(new Uint8Array(await first.arrayBuffer()), 0);
  for (let n = 1; n < pieces; n++) {
    const r = await call({ op: "get", space, id, n });
    if (!r.ok) throw new Error(`Sync server: ${r.status}`);
    out.set(new Uint8Array(await r.arrayBuffer()), n * PIECE);
  }
  return { bytes: out, rev };
}

/**
 * Send a blob. `base`: the revision this device last saw ("new": it should not be there yet; "any": over whatever is).
 * Resolves with the new revision, or with `conflict` - changed on another device since.
 */
export async function sendBlob(space: string, id: string, bytes: Uint8Array, base: number | "new" | "any", meta: string, ttl = 0): Promise<{ rev: number; at: number } | { conflict: true; rev: number | null }> {
  const tx = randomSecret(12).replace(/[-_]/g, "x");
  const pieces = Math.max(1, Math.ceil(bytes.length / PIECE));
  for (let n = 0; n < pieces; n++) {
    const r = await call({ op: "piece", space, id, tx, n }, { method: "PUT", body: bytes.slice(n * PIECE, (n + 1) * PIECE), headers: { "Content-Type": "application/octet-stream" } });
    if (!r.ok) throw new Error(`Sync server: ${r.status}`);
  }
  const r = await call({ op: "commit", space, id, tx, pieces, base, meta, ...(ttl ? { ttl } : {}) }, { method: "POST" });
  if (r.status === 409) return { conflict: true, rev: ((await r.json()) as { rev: number | null }).rev };
  if (!r.ok) throw new Error(`Sync server: ${r.status}`);
  return (await r.json()) as { rev: number; at: number };
}

export async function dropBlob(space: string, id: string): Promise<void> {
  await call({ op: "del", space, id }, { method: "DELETE" });
}

// ---------------------------------------------------------------- one-off hand-overs (a code for some minutes)

/** How long a code works (s). */
export const HANDOVER_TTL = 15 * 60;

/** Leave `v` under `code` (of a kind: "send", "pair") for HANDOVER_TTL; it is gone once fetched. */
export async function handOver(kind: string, code: string, v: unknown): Promise<void> {
  const lock = await lockOf(`${kind}:${code}`);
  const r = await sendBlob(lock.space, "x", await pack(lock, v), "any", "", HANDOVER_TTL);
  if ("conflict" in r) throw new Error("Could not leave it there");
}

/** What was left under `code` (null: nothing - a wrong code, or its time is up). It is taken away. */
export async function takeOver<T>(kind: string, code: string): Promise<T | null> {
  const lock = await lockOf(`${kind}:${code}`);
  const got = await fetchBlob(lock.space, "x");
  if (!got) return null;
  const v = await unpack<T>(lock, got.bytes);
  void dropBlob(lock.space, "x");
  return v;
}
