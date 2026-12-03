// Updates from GitHub: the newest version is kept on the repository's `updates` branch - latest.json (its number, its
// day, what it brings in Polish and English, the names of its files), the update package (.zip) and the Android app
// (.apk) - and each version is also a GitHub Release, to be looked at there. The app asks latest.json (a raw file:
// a browser and the Android app's page may read it, where a Release's download may not be fetched from a page),
// says what the new version brings, and takes its package: in a browser and in the Android app alike, it is loaded
// as an own update package (./package.ts) and the app restarts in it. Asked for: "update from a button, the package
// from GitHub's releases, on the phone and in the browser, with a check and what is new".

import { lang } from "../i18n";
import { loadPackage, packagesSupported } from "./package";

export const REPO = "Inaccurate21/supergeometry.app";
const RAW = `https://raw.githubusercontent.com/${REPO}/updates/`;
export const RELEASES_PAGE = `https://github.com/${REPO}/releases`;

export interface GithubLatest {
  version: string;
  date: string;
  notes: { pl?: string[]; en?: string[] };
  /** The update package's file on the branch. */
  zip: string;
  /** The Android app's file, and its version, if one is there. */
  apk?: string;
  apkVersion?: string;
}

/** a < b, by their numbers (0.10.9.1 < 0.10.10.0). */
export function olderThan(a: string, b: string): boolean {
  const pa = a.split(".").map((x) => parseInt(x, 10) || 0);
  const pb = b.split(".").map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d < 0;
  }
  return false;
}

/** What GitHub says the newest version is (null: it could not be asked - no connection, nothing there yet). */
export async function latestOnGithub(): Promise<GithubLatest | null> {
  try {
    const stop = new AbortController();
    const t = setTimeout(() => stop.abort(), 8000);
    const r = await fetch(`${RAW}latest.json?t=${Date.now()}`, { cache: "no-store", signal: stop.signal });
    clearTimeout(t);
    if (!r.ok) return null;
    const j = (await r.json()) as GithubLatest;
    return typeof j.version === "string" && typeof j.zip === "string" ? j : null;
  } catch {
    return null;
  }
}

/** Is the version on GitHub newer than this one? */
export function isNewer(l: GithubLatest | null): boolean {
  return !!l && olderThan(__APP_VERSION__, l.version);
}

/** What the new version brings, in the app's language (English where it has no Polish). */
export function notesOf(l: GithubLatest): string[] {
  return (lang === "pl" ? l.notes.pl : l.notes.en) ?? l.notes.en ?? l.notes.pl ?? [];
}

export const apkUrl = (l: GithubLatest): string | null => (l.apk ? RAW + l.apk : null);

/** The new version's package downloaded and loaded: the app restarts in it (the caller saves the project first). */
export async function installFromGithub(l: GithubLatest, progress: (text: string) => void): Promise<void> {
  if (!packagesSupported()) throw new Error("This browser can't run an update package here (it needs the built app, over https or on localhost).");
  const r = await fetch(RAW + l.zip, { cache: "no-store" });
  if (!r.ok || !r.body) throw new Error(`The package could not be downloaded (${r.status})`);
  const total = Number(r.headers.get("content-length")) || 0;
  const reader = r.body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    progress(total ? `${Math.round((got / total) * 100)}%` : `${(got / 1048576).toFixed(1)} MB`);
  }
  const file = new File(parts as BlobPart[], l.zip, { type: "application/zip" });
  await loadPackage(file, progress);
}
