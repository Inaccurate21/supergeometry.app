// A project file signed: File › Sign and save… writes the project with a "signature" at its end - who signed it,
// their public key, when, and an ECDSA P-256 signature of everything else in the file. Opened again (or checked by
// File › Check a signature…), the signature is checked against the file as it is now: any change after signing -
// one number - makes it fail, and the app says so. The signing key is made once on this device and kept in its
// browser storage (it cannot be read out); the public key travels in the file, and its short fingerprint is shown so
// two people can compare it.

export interface Signature {
  by: string;
  at: string;
  /** The public key (JWK, EC P-256). */
  key: JsonWebKey;
  /** Base64 of the raw (r|s) signature. */
  sig: string;
}

export type Check = { state: "none" } | { state: "good"; by: string; at: string; fingerprint: string } | { state: "bad"; by: string; at: string; fingerprint: string; why: string };

const ALG = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGN = { name: "ECDSA", hash: "SHA-256" } as const;
const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** What is signed: the file's JSON without its signature, written as JSON writes it, and who signed it and when. */
export function signedText(doc: Record<string, unknown>, by: string, at: string): string {
  const rest = { ...doc };
  delete rest.signature;
  return `${JSON.stringify(rest)}\n${by}\n${at}`;
}
const projectText = (doc: Record<string, unknown>) => {
  const rest = { ...doc };
  delete rest.signature;
  return JSON.stringify(rest);
};

/** A short fingerprint of a public key (first 16 hex digits of SHA-256 of x|y), in groups of four. */
export async function fingerprint(key: JsonWebKey): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${key.x}|${key.y}`)));
  const hex = [...h.slice(0, 8)].map((x) => x.toString(16).padStart(2, "0")).join("");
  return hex.match(/.{4}/g)!.join(" ").toUpperCase();
}

/** The project's text signed with this key pair: the same JSON with "signature" added last. */
export async function signProject(doc: Record<string, unknown>, keys: CryptoKeyPair, by: string, at = new Date().toISOString()): Promise<string> {
  const who = by.trim() || "?";
  const text = projectText(doc);
  const sig = await crypto.subtle.sign(SIGN, keys.privateKey, new TextEncoder().encode(signedText(doc, who, at)));
  const key = await crypto.subtle.exportKey("jwk", keys.publicKey);
  const signature: Signature = { by: who, at, key: { kty: key.kty, crv: key.crv, x: key.x, y: key.y }, sig: b64(sig) };
  return JSON.stringify({ ...JSON.parse(text), signature });
}

/** A project file's text checked: not signed, signed and as it was, or changed since (or a damaged signature). */
export async function checkProject(fileText: string): Promise<Check> {
  let doc: Record<string, unknown>;
  try {
    doc = JSON.parse(fileText);
  } catch {
    return { state: "none" };
  }
  const s = doc.signature as Signature | undefined;
  if (!s || typeof s !== "object" || !s.key || !s.sig) return { state: "none" };
  const fp = await fingerprint(s.key).catch(() => "?");
  try {
    const pub = await crypto.subtle.importKey("jwk", { ...s.key, ext: true }, ALG, true, ["verify"]);
    const ok = await crypto.subtle.verify(SIGN, pub, unb64(s.sig), new TextEncoder().encode(signedText(doc, String(s.by), String(s.at))));
    return ok ? { state: "good", by: s.by, at: s.at, fingerprint: fp } : { state: "bad", by: s.by, at: s.at, fingerprint: fp, why: "the file was changed after it was signed" };
  } catch {
    return { state: "bad", by: s.by, at: s.at, fingerprint: fp, why: "the signature is damaged" };
  }
}

// ------------------------------------------------------------------ add-on packs (a pack.sig in the ZIP)

/** What a pack's signature covers: every file of the pack but pack.sig, each by its SHA-256, in name order. */
async function packText(files: Map<string, Uint8Array>, by: string, at: string): Promise<string> {
  const names = [...files.keys()].filter((k) => !/(^|\/)pack\.sig$/i.test(k) && !k.endsWith("/")).sort();
  const lines: string[] = [];
  for (const n of names) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", files.get(n)! as Uint8Array<ArrayBuffer>));
    lines.push(`${n}:${[...h].map((x) => x.toString(16).padStart(2, "0")).join("")}`);
  }
  return `${lines.join("\n")}\n${by}\n${at}`;
}

/** The pack.sig for these files (the text of a pack.sig file). */
export async function signPack(files: Map<string, Uint8Array>, keys: CryptoKeyPair, by: string, at = new Date().toISOString()): Promise<string> {
  const who = by.trim() || "?";
  const sig = await crypto.subtle.sign(SIGN, keys.privateKey, new TextEncoder().encode(await packText(files, who, at)));
  const key = await crypto.subtle.exportKey("jwk", keys.publicKey);
  const signature: Signature = { by: who, at, key: { kty: key.kty, crv: key.crv, x: key.x, y: key.y }, sig: b64(sig) };
  return JSON.stringify(signature);
}

/** A pack's files checked against its pack.sig: none, as signed, or changed since (a file added, taken out or changed). */
export async function checkPack(files: Map<string, Uint8Array>): Promise<Check> {
  const at = [...files.keys()].find((k) => /(^|\/)pack\.sig$/i.test(k));
  if (!at) return { state: "none" };
  let s: Signature;
  try {
    s = JSON.parse(new TextDecoder().decode(files.get(at)!));
  } catch {
    return { state: "bad", by: "?", at: "", fingerprint: "?", why: "the signature is damaged" };
  }
  if (!s || typeof s !== "object" || !s.key || !s.sig) return { state: "bad", by: "?", at: "", fingerprint: "?", why: "the signature is damaged" };
  const fp = await fingerprint(s.key).catch(() => "?");
  try {
    const pub = await crypto.subtle.importKey("jwk", { ...s.key, ext: true }, ALG, true, ["verify"]);
    const ok = await crypto.subtle.verify(SIGN, pub, unb64(s.sig), new TextEncoder().encode(await packText(files, String(s.by), String(s.at))));
    return ok ? { state: "good", by: s.by, at: s.at, fingerprint: fp } : { state: "bad", by: s.by, at: s.at, fingerprint: fp, why: "the pack was changed after it was signed" };
  } catch {
    return { state: "bad", by: s.by, at: s.at, fingerprint: fp, why: "the signature is damaged" };
  }
}

export const newKeys = (): Promise<CryptoKeyPair> => crypto.subtle.generateKey(ALG, false, ["sign", "verify"]) as Promise<CryptoKeyPair>;

// ------------------------------------------------------------------ this device's key (IndexedDB: kept, never read out)

const DB = "sg-signing";
function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("keys");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** This device's signing keys, made the first time they are asked for. */
export async function deviceKeys(): Promise<CryptoKeyPair> {
  const d = await db();
  const got = await new Promise<CryptoKeyPair | undefined>((resolve, reject) => {
    const q = d.transaction("keys").objectStore("keys").get("me");
    q.onsuccess = () => resolve(q.result as CryptoKeyPair | undefined);
    q.onerror = () => reject(q.error);
  });
  if (got) return (d.close(), got);
  const keys = await newKeys();
  await new Promise<void>((resolve, reject) => {
    const q = d.transaction("keys", "readwrite").objectStore("keys").put(keys, "me");
    q.onsuccess = () => resolve();
    q.onerror = () => reject(q.error);
  });
  d.close();
  return keys;
}
