// An update package's files kept for public/sw.js (Cache Storage "sg-package"): shared by the app (Settings →
// Update, GitHub updates: ./package.ts) and the site's start page (src/boot/boot.ts), which takes the app from
// GitHub so that the site itself serves next to nothing. No imports of the app here: the start page is tiny.

/** The store the package's files are kept in (public/sw.js reads it by this name). */
export const PACKAGE = "sg-package";
/** What the package is, kept beside its files. */
export const META = "__sg-package.json";

export interface PackageInfo {
  /** The package file's name. */
  name: string;
  /** Its main script (names the build). */
  build: string;
  /** When it was loaded (ISO time). */
  loaded: string;
  /** The app's version in it, when it says. */
  version?: string;
}

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json",
  webmanifest: "application/manifest+json",
  wasm: "application/wasm",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  ico: "image/x-icon",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
  txt: "text/plain; charset=utf-8",
  xml: "application/xml",
};

const typeOf = (path: string) => TYPES[path.split(".").pop()!.toLowerCase()] ?? "application/octet-stream";

const scopeUrl = () => new URL("./", location.href).href;

/** Keep the files of an unzipped build (the caller has registered the service worker). Rejects with a sentence. */
export async function storePackage(entries: Record<string, Uint8Array>, name: string, progress: (text: string) => void): Promise<PackageInfo> {
  // The app's folder: where its index.html is (the zip may hold it inside a folder).
  const pages = Object.keys(entries).filter((p) => /(^|\/)index\.html$/.test(p) && !p.includes("__MACOSX"));
  pages.sort((a, b) => a.split("/").length - b.split("/").length);
  const page = pages[0];
  if (!page) throw new Error("No index.html in that .zip: it has to be the app's built folder (dist).");
  const root = page.slice(0, -"index.html".length);
  const html = new TextDecoder().decode(entries[page]);
  const build = html.match(/index-[\w-]+\.js/)?.[0];
  if (!build || !entries[`${root}assets/${build}`]) throw new Error("That .zip isn't a build of superGeometry.app (its main script is missing).");
  let version: string | undefined;
  try {
    version = (JSON.parse(new TextDecoder().decode(entries[`${root}version.json`])) as { version?: string }).version;
  } catch {
    // no version.json: fine
  }
  const files = Object.keys(entries).filter((p) => p.startsWith(root) && !p.endsWith("/") && !p.includes("__MACOSX"));
  await caches.delete(PACKAGE);
  const store = await caches.open(PACKAGE);
  const base = scopeUrl();
  let done = 0;
  for (const p of files) {
    const rel = p.slice(root.length);
    // (The service worker comes from the site: a package's own one would be the site's from then on.)
    if (rel === "sw.js") continue;
    const body = new Blob([entries[p] as BlobPart], { type: typeOf(rel) });
    await store.put(new URL(rel, base).href, new Response(body, { headers: { "Content-Type": typeOf(rel) } }));
    if (rel === "index.html") await store.put(base, new Response(body, { headers: { "Content-Type": typeOf(rel) } }));
    done++;
    if (done % 10 === 0) progress(`${Math.round((100 * done) / files.length)}%`);
  }
  const info: PackageInfo = { name, build, loaded: new Date().toISOString(), version };
  await store.put(new URL(META, base).href, new Response(JSON.stringify(info), { headers: { "Content-Type": "application/json" } }));
  // Ask the browser not to clear it when space runs low.
  void navigator.storage?.persist?.().catch(() => false);
  return info;
}
