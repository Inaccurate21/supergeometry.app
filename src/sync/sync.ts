// Projects kept the same on a phone and a computer (More → Sync). Asked for: "a sensible way to share projects
// between a phone and a computer, easily - QR pairing, sync, sending one".
//
// Paired devices share a secret (a QR code shown on one, scanned on the other - or a code typed). With it each sends
// its projects, sealed (src/sync/cloud.ts), and takes the others'. A project has the same id on every device.
//
// What each device remembers of each project: the revision of it it last sent or took, and a fingerprint of its text
// then. A round, for each project:
// - changed here only: sent (only if it is still at that revision there - else changed on both, below);
// - changed there only: taken (the open project too, if it has not been changed here meanwhile);
// - changed on both: both kept - the other device's as a project of its own, "name (device)"; nothing is lost;
// - deleted here: deleted there too; deleted there: kept here, no longer synced.
// Rounds: when the app starts, comes back to the front, a minute after the project was changed, every few minutes.

import { tr } from "../i18n";
import { libraryEntries, keepProject, newProjectId, projectText } from "../doc/library";
import { fetchBlob, fingerprint, list, lockOf, openMeta, pack, sealMeta, sendBlob, dropBlob, unpack, type Lock, type RemoteEntry } from "./cloud";

const KEY = "sg.sync";

export interface SyncState {
  /** The pairing's secret (none: not paired). */
  secret?: string;
  /** This device's name, as the others show it (e.g. a copy kept from it). */
  device: string;
  /** Syncing on (paired, and not paused). */
  on: boolean;
  /** Per project: the revision last sent or taken, and its text's fingerprint then. */
  known: Record<string, { rev: number; hash: string }>;
  /** Deleted here since: deleted there at the next round. */
  gone: string[];
  /** Not synced (deleted on another device: kept here as it is). */
  off: string[];
  /** When the last round ended well (ms), and what it did. */
  last?: number;
  lastNote?: string;
}

function defaultDevice(): string {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? "Phone" : "Tablet";
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad|Macintosh.*Mobile/i.test(ua)) return "iPad";
  return "Computer";
}

export function syncState(): SyncState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<SyncState> | null;
    return { device: defaultDevice(), on: false, known: {}, gone: [], off: [], ...(s ?? {}) };
  } catch {
    return { device: defaultDevice(), on: false, known: {}, gone: [], off: [] };
  }
}
function saveState(s: SyncState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* (kept for this run) */
  }
  listeners.forEach((f) => f());
}
const listeners = new Set<() => void>();
export function onSyncChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}
export function patchSync(p: Partial<SyncState>): void {
  saveState({ ...syncState(), ...p });
}

/** Paired with this secret now: every project of this device goes into the shared space at the first round. */
export function pairWith(secret: string): void {
  const s = syncState();
  // (Another pairing's memory means nothing to this one.)
  saveState({ ...s, secret, on: true, known: s.secret === secret ? s.known : {}, gone: [], off: [] });
}
export function unpair(): void {
  const s = syncState();
  saveState({ device: s.device, on: false, known: {}, gone: [], off: [] });
}

/** A project deleted on this device (from the list): deleted on the others at the next round. */
export function forgetSynced(id: string): void {
  const s = syncState();
  if (!s.secret || !s.known[id]) return;
  delete s.known[id];
  saveState({ ...s, gone: [...new Set([...s.gone, id])] });
}

/** What the app gives a round: the open project, and how to show what came. */
export interface SyncHost {
  openId(): string | null;
  /** The open project's text now (the library's copy can be a little behind it). */
  openText(): string;
  /** The open project as another device left it (not changed here meanwhile). */
  applyOpen(text: string): void;
  /** The project list changed (projects came, a copy was kept). */
  changed(): void;
}

interface Payload {
  name: string;
  text: string;
  thumb?: string;
  device: string;
  modified: number;
}
interface Meta {
  name: string;
  device: string;
  modified: number;
}

/** What a round did (said as it is shown), and whether anything came from another device. */
export interface RoundNote {
  note: string;
  news: boolean;
}
let running: Promise<RoundNote> | null = null;

/** One round now (one at a time: a second call waits for the one under way). Resolves with what it did. */
export function syncNow(host: SyncHost): Promise<RoundNote> {
  running ??= round(host).finally(() => (running = null));
  return running;
}

async function round(host: SyncHost): Promise<RoundNote> {
  const s = syncState();
  if (!s.secret || !s.on) return { note: "", news: false };
  const lock = await lockOf(s.secret);
  let sent = 0, took = 0, both = 0, removed = 0;

  // Deleted here: there too.
  for (const id of s.gone) await dropBlob(lock.space, id).catch(() => undefined);
  s.gone = [];

  const remote = new Map<string, RemoteEntry>((await list(lock.space)).map((r) => [r.id, r]));
  const entries = await libraryEntries();
  const openId = host.openId();

  const textOf = async (id: string) => (id === openId ? host.openText() : await projectText(id));
  const send = async (id: string, text: string, base: number | "new" | "any", name: string, thumb?: string) => {
    const payload: Payload = { name, text, thumb, device: s.device, modified: Date.now() };
    const meta = await sealMeta(lock, { name, device: s.device, modified: payload.modified } satisfies Meta);
    return sendBlob(lock.space, id, await pack(lock, payload), base, meta);
  };
  /** Another device's version of `id`, kept here as `as` (its own id, or a new one for a copy). */
  const take = async (id: string, as: string, suffix = ""): Promise<{ text: string; rev: number } | null> => {
    const got = await fetchBlob(lock.space, id);
    if (!got) return null;
    const p = await unpack<Payload>(lock, got.bytes);
    const name = suffix ? `${p.name} (${suffix || p.device})` : p.name;
    let text = p.text;
    if (suffix) {
      try {
        const d = JSON.parse(text);
        d.name = name;
        text = JSON.stringify(d);
      } catch {
        /* (its name in the list still says which it is) */
      }
    }
    if (as === openId) {
      host.applyOpen(text);
      text = host.openText();
    }
    await keepProject(as, name, text, p.thumb);
    return { text, rev: got.rev };
  };

  for (const e of entries) {
    if (s.off.includes(e.id)) continue;
    const text = await textOf(e.id);
    if (!text) continue;
    const hash = await fingerprint(text);
    // (Its name as the project itself has it: the list's can be a little behind the open one.)
    let name = e.name;
    try {
      name = (JSON.parse(text) as { name?: string }).name || e.name;
    } catch {
      /* (the list's) */
    }
    const known = s.known[e.id];
    const r = remote.get(e.id);
    remote.delete(e.id);
    if (!r) {
      // Deleted on another device: kept here, synced no more. Never there: sent.
      if (known) {
        delete s.known[e.id];
        s.off.push(e.id);
        removed++;
        continue;
      }
      const out = await send(e.id, text, "new", name, e.thumb);
      if ("rev" in out && !("conflict" in out)) (s.known[e.id] = { rev: out.rev, hash }), sent++;
      continue;
    }
    const changedHere = !known || known.hash !== hash;
    const changedThere = !known || known.rev !== r.rev;
    if (!changedHere && !changedThere) continue;
    if (!changedHere) {
      const got = await take(e.id, e.id);
      if (got) (s.known[e.id] = { rev: got.rev, hash: await fingerprint(got.text) }), took++;
      continue;
    }
    if (!changedThere) {
      const out = await send(e.id, text, r.rev, name, e.thumb);
      if (!("conflict" in out)) (s.known[e.id] = { rev: out.rev, hash }), sent++;
      continue;
    }
    // Changed on both (or met for the first time, different): theirs kept beside, ours sent over it.
    const theirs = await fetchBlob(lock.space, e.id);
    const same = theirs && (await fingerprint((await unpack<Payload>(lock, theirs.bytes)).text)) === hash;
    if (same) {
      s.known[e.id] = { rev: theirs.rev, hash };
      continue;
    }
    const meta = await openMeta<Meta>(lock, r.meta);
    await take(e.id, newProjectId(), meta?.device || "other device");
    const out = await send(e.id, text, "any", name, e.thumb);
    if (!("conflict" in out)) s.known[e.id] = { rev: out.rev, hash };
    both++;
  }
  // Only there: taken.
  for (const r of remote.values()) {
    if (s.off.includes(r.id) || r.id === "x") continue;
    const got = await take(r.id, r.id);
    if (got) (s.known[r.id] = { rev: got.rev, hash: await fingerprint(got.text) }), took++;
  }
  const say = (n: number, text: string) => (n ? tr(text).replace("{0}", String(n)) : "");
  const parts = [say(sent, "sent {0}"), say(took, "received {0}"), say(both, "{0} changed on both (both kept)"), say(removed, "{0} deleted elsewhere (kept here)")].filter(Boolean);
  const note = parts.length ? parts.join(", ") : tr("up to date");
  saveState({ ...syncState(), known: s.known, gone: s.gone, off: s.off, last: Date.now(), lastNote: note });
  if (took || both) host.changed();
  return { note, news: !!(took || both) };
}

/** The secret's lock, for the window (to show a QR code of it). */
export async function currentLock(): Promise<Lock | null> {
  const s = syncState();
  return s.secret ? lockOf(s.secret) : null;
}
