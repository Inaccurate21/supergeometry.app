// Send to slicer › the computer in this network: the file goes over Wi-Fi to the receiver ("odbiornik", receiver/)
// on a laptop, which saves it and opens it in the slicer there.
//
// - Pairing: the receiver shows a QR code (its page, or gear › Units & grid › Computer in this network in the app there); the phone scans
//   it once. It holds SGR1|id|name|port|addresses|key (key: 32 bytes, base64url).
// - A file: POST http://<address>:<port>/v1/file, the body sealed with that key (AES-256-GCM, the same as
//   receiver/proto.go): nonce 12 + sealed(time 8 + name length 2 + name + file), additional data "sgr1".
// - From the Android app the request goes through the app (SGAndroid.lanRequest: the page is https, the receiver
//   plain http, and only home-network addresses are let through). From a browser on the computer itself the
//   receiver at 127.0.0.1 is reached directly (browsers let an https page talk to http://127.0.0.1).
// Nothing goes over the internet; the receiver opens only what was sealed with its key.

export interface Receiver {
  id: string;
  name: string;
  port: number;
  addresses: string[];
  /** The key, base64url. */
  key: string;
  /** The address that answered last (tried first). */
  last?: string;
}

const STORE = "sg.receiver";
export const RECEIVER_PORT = 47800;
/** The receiver's version the app offers (receiver/main.go `version`); its files: GitHub release odbiornik-<version>. */
export const RECEIVER_VERSION = "1.0.0";
const REPO = "Inaccurate21/supergeometry.app";

/** What a QR code of a receiver says; null: not one. */
export function parsePair(text: string): Receiver | null {
  const p = text.trim().split("|");
  if (p.length !== 6 || p[0] !== "SGR1") return null;
  const [, id, name, port, addrs, key] = p;
  const n = Number(port);
  if (!/^[0-9a-f]{6,32}$/.test(id) || !(n > 0 && n < 65536) || !/^[A-Za-z0-9_-]{43}$/.test(key)) return null;
  const addresses = addrs.split(",").filter((a) => /^\d{1,3}(\.\d{1,3}){3}$/.test(a));
  return { id, name: name || "?", port: n, addresses, key };
}

function fromB64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

function toB64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** The body to send: the file sealed with the receiver's key (receiver/proto.go reads it). */
export async function sealFile(keyB64url: string, name: string, data: Uint8Array, now = Date.now()): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", fromB64url(keyB64url) as BufferSource, "AES-GCM", false, ["encrypt"]);
  const nb = new TextEncoder().encode(name);
  const plain = new Uint8Array(10 + nb.length + data.length);
  const dv = new DataView(plain.buffer);
  dv.setBigUint64(0, BigInt(now));
  dv.setUint16(8, nb.length);
  plain.set(nb, 10);
  plain.set(data, 10 + nb.length);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode("sgr1") }, key, plain as BufferSource));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return out;
}

export function savedReceiver(): Receiver | null {
  try {
    const r = JSON.parse(localStorage.getItem(STORE) || "null") as Receiver | null;
    return r && r.id && r.key ? r : null;
  } catch {
    return null;
  }
}

export function keepReceiver(r: Receiver | null): void {
  if (r) localStorage.setItem(STORE, JSON.stringify(r));
  else localStorage.removeItem(STORE);
}

/** What the Android app adds for this (MainActivity.lanRequest / lanFind). */
interface LanBridge {
  lanRequest(id: string, url: string, base64: string, timeoutMs: number): void;
  lanFind(id: string, receiver: string, port: number, timeoutMs: number): void;
}

const lanBridge = (): LanBridge | null => {
  const b = (globalThis as { SGAndroid?: Partial<LanBridge> }).SGAndroid;
  return b && typeof b.lanRequest === "function" ? (b as LanBridge) : null;
};

const waiting = new Map<string, (json: string) => void>();
let seq = 0;
function viaApp(call: (id: string) => void, timeoutMs: number): Promise<string> {
  const g = globalThis as { __sgLan?: (id: string, json: string) => void };
  g.__sgLan ??= (id, json) => {
    waiting.get(id)?.(json);
    waiting.delete(id);
  };
  const id = `l${++seq}`;
  return new Promise((resolve) => {
    const t = setTimeout(() => (waiting.delete(id), resolve('{"status":0,"error":"no answer"}')), timeoutMs + 65000);
    waiting.set(id, (j) => (clearTimeout(t), resolve(j)));
    call(id);
  });
}

/** A request to a receiver: {status, body} (status 0: not reached). */
export async function lanRequest(url: string, body: Uint8Array | null, timeoutMs = 2500): Promise<{ status: number; body: string; error?: string }> {
  const app = lanBridge();
  if (app) {
    const j = await viaApp((id) => app.lanRequest(id, url, body ? toB64(body) : "", timeoutMs), timeoutMs);
    try {
      const o = JSON.parse(j) as { status?: number; body?: string; error?: string };
      return { status: o.status ?? 0, body: o.body ?? "", error: o.error };
    } catch {
      return { status: 0, body: "", error: "broken answer" };
    }
  }
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), body ? Math.max(timeoutMs, 60000) : timeoutMs);
  try {
    const r = await fetch(url, body ? { method: "POST", body: body as BodyInit, signal: ctl.signal, headers: { "Content-Type": "application/octet-stream" } } : { signal: ctl.signal });
    return { status: r.status, body: await r.text() };
  } catch (err) {
    return { status: 0, body: "", error: (await networkBlocked()) ? BLOCKED : (err as Error).message };
  } finally {
    clearTimeout(t);
  }
}

/** Said when the browser keeps the page from this computer's (or the home network's) devices. */
export const BLOCKED = "The browser does not let this page reach devices in your network: allow it (the icon at the left of the address › Local network access, or the site's settings) and send again";

/** The browser's permission for devices in the home network (and this computer) has been refused. */
export async function networkBlocked(): Promise<boolean> {
  const perms = (globalThis as { navigator?: { permissions?: { query(d: { name: string }): Promise<{ state: string }> } } }).navigator?.permissions;
  if (!perms) return false;
  for (const name of ["local-network-access", "local-network", "loopback-network"]) {
    try {
      if ((await perms.query({ name })).state === "denied") return true;
    } catch {
      /* not a permission this browser has */
    }
  }
  return false;
}

/** Whether files can be sent to a computer from here (the Android app, or a browser - to this computer's receiver). */
export const canSendLan = (): boolean => !!lanBridge() || typeof fetch === "function";

async function hello(addr: string, port: number, id: string): Promise<boolean> {
  const r = await lanRequest(`http://${addr}:${port}/v1/hello`, null, 1500);
  if (r.status !== 200) return false;
  try {
    return (JSON.parse(r.body) as { id?: string }).id === id;
  } catch {
    return false;
  }
}

/** The address the paired receiver answers at now (the one before, those in its QR code, this computer, a search). */
async function reach(r: Receiver): Promise<string | null> {
  const tried = new Set<string>();
  const order = [r.last, ...r.addresses, "127.0.0.1"].filter((a): a is string => !!a);
  for (const a of order) {
    if (tried.has(a)) continue;
    tried.add(a);
    if (await hello(a, r.port, r.id)) return a;
  }
  const app = (globalThis as { SGAndroid?: Partial<LanBridge> }).SGAndroid;
  if (app && typeof app.lanFind === "function") {
    const j = await viaApp((id) => app.lanFind!(id, r.id, r.port + 1, 2000), 2000);
    try {
      const o = JSON.parse(j) as { address?: string; port?: number };
      if (o.address && (await hello(o.address, o.port ?? r.port, r.id))) {
        if (o.port) r.port = o.port;
        return o.address;
      }
    } catch {
      /* not found */
    }
  }
  return null;
}

export interface LanSent {
  computer: string;
  saved: string;
  opened: boolean;
}

/** Sends a file to the paired computer. Throws with why when it can't (not paired, not reached, refused). */
export async function sendToComputer(blob: Blob, name: string, r = savedReceiver()): Promise<LanSent> {
  if (!r) throw new Error("No computer paired: gear › Units & grid › Computer in this network");
  const addr = await reach(r);
  if (!addr) throw new Error((await networkBlocked()) ? BLOCKED : `${r.name} did not answer - is it on, in this Wi-Fi, with the receiver running?`);
  if (r.last !== addr) keepReceiver({ ...r, last: addr });
  const body = await sealFile(r.key, name, new Uint8Array(await blob.arrayBuffer()));
  const res = await lanRequest(`http://${addr}:${r.port}/v1/file`, body, 4000);
  let o: { ok?: boolean; error?: string; saved?: string; opened?: boolean; computer?: string } = {};
  try {
    o = JSON.parse(res.body);
  } catch {
    /* no answer to read */
  }
  if (res.status === 401) throw new Error(`${r.name} has a new key - pair again`);
  if (res.status !== 200 || !o.ok) throw new Error(o.error || res.error || `${r.name} did not take the file`);
  return { computer: o.computer || r.name, saved: o.saved || name, opened: !!o.opened };
}

/** This computer's receiver, if one runs here: its pairing (as in its QR code), or null. */
export async function localReceiver(port = RECEIVER_PORT): Promise<{ text: string; name: string; addresses: string[] } | null> {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 1500);
    const r = await fetch(`http://127.0.0.1:${port}/v1/pair`, { signal: ctl.signal });
    clearTimeout(t);
    if (!r.ok) return null;
    const o = (await r.json()) as { text?: string; name?: string; addresses?: string[] };
    return o.text ? { text: o.text, name: o.name ?? "", addresses: o.addresses ?? [] } : null;
  } catch {
    return null;
  }
}

export type DesktopOS = "windows" | "macos-apple" | "macos-intel" | "linux";

/** The computer this runs on, by what the browser says (null: a phone or tablet). */
export function desktopOS(nav: { userAgent: string; platform?: string; maxTouchPoints?: number } = navigator): DesktopOS | null {
  const ua = nav.userAgent;
  if (/Android|iPhone|iPad|iPod/i.test(ua)) return null;
  if (/Macintosh|Mac OS X/i.test(ua)) return (nav.maxTouchPoints ?? 0) > 1 ? null : "macos-apple";
  if (/Windows/i.test(ua)) return "windows";
  if (/Linux|X11|CrOS/i.test(ua)) return "linux";
  return null;
}

export const RECEIVER_FILES: Record<DesktopOS, string> = {
  windows: "superGeometry-odbiornik.exe",
  "macos-apple": "superGeometry-odbiornik-macos-apple.zip",
  "macos-intel": "superGeometry-odbiornik-macos-intel.zip",
  linux: "superGeometry-odbiornik-linux",
};

export const receiverUrl = (os: DesktopOS): string => `https://github.com/${REPO}/releases/download/odbiornik-${RECEIVER_VERSION}/${RECEIVER_FILES[os]}`;
