// Own update package (Settings → Update): a .zip of a build of the app - the
// dist folder that `npm run build` writes, which `npm run package` zips - read
// from this device. Its files are kept in the browser (Cache Storage, under
// PACKAGE) and public/sw.js serves them in place of the site's: the app then
// runs that version, even in an installed app (PWA) and with no connection.
// Removing it (or More → Update) goes back to the site's version.

import { unzipSync } from "fflate";
import { loadedBuild } from "./update";
import { META, PACKAGE, storePackage, type PackageInfo } from "./packageStore";

export { PACKAGE, type PackageInfo } from "./packageStore";

/** Can this browser run a package (a built app over https or localhost)? */
export function packagesSupported(): boolean {
  return "serviceWorker" in navigator && "caches" in window && window.isSecureContext && !!loadedBuild();
}

const scope = () => new URL("./", location.href).href;

/** The package in use, if there is one. */
export async function packageInUse(): Promise<PackageInfo | null> {
  try {
    if (!("caches" in window) || !(await caches.has(PACKAGE))) return null;
    const res = await (await caches.open(PACKAGE)).match(new URL(META, scope()).href);
    return res ? ((await res.json()) as PackageInfo) : null;
  } catch {
    return null;
  }
}

/**
 * Read the package file and keep its files for the service worker. Resolves
 * with what it is, or rejects with a sentence to show. The caller reloads.
 */
export async function loadPackage(file: File, progress: (text: string) => void): Promise<PackageInfo> {
  if (!packagesSupported()) throw new Error("This browser can't run an update package here (it needs the built app, over https or on localhost).");
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new Error("That file isn't a .zip that can be read.");
  }
  // The service worker that serves them (it stays registered while a package is in use).
  progress("…");
  await navigator.serviceWorker.register("./sw.js");
  await navigator.serviceWorker.ready;
  return storePackage(entries, file.name, progress);
}

/** Stop using the package: the site's version loads again (the caller reloads). */
export async function removePackage(keepWorker: boolean): Promise<void> {
  try {
    await caches.delete(PACKAGE);
    if (!keepWorker) for (const r of (await navigator.serviceWorker?.getRegistrations?.()) ?? []) await r.unregister();
  } catch {
    // nothing kept
  }
}
