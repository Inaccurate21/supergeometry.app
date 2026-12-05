// The update window's own part (More → Update): updates come from this fork's GitHub only - its newest version's
// package (taken in a browser and in the Android app alike) and its Android app, each checked against the one
// running. (The site's own newer builds - the original app's - are not offered: asked for, "only our package from
// GitHub and the APK, with a check whether a new one is out".) Also an own update package to load by hand.

import type { DocStore } from "../doc/store";
import { androidInfo } from "../diagnostics";
import { loadPackage, packageInUse, packagesSupported, type PackageInfo } from "./package";
import type { UI } from "./ui";
import { el } from "./ui";
import { apkUrl, installFromGithub, isNewer, latestOnGithub, notesOf, olderThan, RELEASES_PAGE, type GithubLatest } from "./githubUpdate";

let pkg: PackageInfo | null = null;
let pkgBusy = "";
let asked = false;
/** What GitHub said (undefined: not asked yet; null: could not be asked), and a download under way. */
let gh: GithubLatest | null | undefined;
let ghBusy = "";
let ghAsking: Promise<GithubLatest | null> | null = null;

/** What is known of the package in use (asked once). */
export async function readPackageState(): Promise<void> {
  if (asked) return;
  asked = true;
  pkg = await packageInUse().catch(() => null);
}

/** GitHub's newest version: asked once (again with `fresh`), the same question shared while it is out. */
export async function askGithub(fresh = false): Promise<GithubLatest | null> {
  if (gh !== undefined && !fresh) return gh;
  ghAsking ??= latestOnGithub().then((l) => {
    gh = l;
    ghAsking = null;
    return l;
  });
  return ghAsking;
}

/** The Android app running this page: its version, if it is one. */
function nativeVersion(): string | null {
  const n = androidInfo();
  return n ? String(n.versionName ?? "") : null;
}

/** A newer Android app on GitHub than the one running (only in the Android app). */
export function newerApk(l: GithubLatest | null | undefined): boolean {
  const mine = nativeVersion();
  return !!l && !!mine && !!l.apkVersion && !!apkUrl(l) && olderThan(mine, l.apkVersion);
}

/** The newest version's package from GitHub, downloaded and loaded; the app restarts in it. */
export async function installGithub(ui: UI, store: DocStore, progress: (text: string) => void): Promise<void> {
  const l = gh ?? (await askGithub(true));
  if (!l) return ui.toast("GitHub could not be asked (no connection, or nothing published yet).", "error");
  if (ghBusy) return;
  ghBusy = "0%";
  progress(ghBusy);
  try {
    await store.flush();
    await installFromGithub(l, (t) => progress((ghBusy = t)));
    ui.toast(`Version ${l.version} installed: the app restarts in it.`);
    setTimeout(() => location.reload(), 600);
  } catch (e) {
    ghBusy = "";
    progress("");
    ui.toast(e instanceof Error ? e.message : String(e), "error");
  }
}

/** The GitHub, Android and package rows, into `host` (drawn again by `refresh`). */
export function packageSection(host: HTMLElement, ui: UI, store: DocStore, refresh: () => void): void {
  host.append(el("div", "update-sub", "Updates from GitHub"));
  const ask = async () => {
    const p = askGithub(true);
    refresh();
    await p;
    refresh();
  };
  if (gh === undefined && !ghAsking) void ask();
  if (ghAsking) host.append(el("div", "pop-note", "Asking GitHub…"));
  else if (gh === null) host.append(el("div", "pop-note", "GitHub could not be asked (no connection, or nothing published yet)."));
  else if (gh) {
    const newer = isNewer(gh);
    host.append(el("div", "pop-note", newer ? `New on GitHub: version ${gh.version} (${gh.date}). You have ${__APP_VERSION__}.` : `You have the newest version (${__APP_VERSION__}).`));
    if (newer) {
      const notes = notesOf(gh);
      if (notes.length) {
        const ul = el("ul", "update-gh-notes");
        for (const n of notes) ul.append(el("li", "", n));
        host.append(ul);
      }
      const go = el("button", "pop-row primary-row", ghBusy ? `Downloading… ${ghBusy}` : `Download and install ${gh.version}`);
      go.disabled = !!ghBusy;
      go.addEventListener("click", () => void installGithub(ui, store, refresh));
      host.append(go);
    }
  }
  const again = el("button", "pop-row", "Check for updates");
  again.disabled = !!ghAsking;
  again.addEventListener("click", () => void ask());
  const page = el("a", "pop-row", "Releases on GitHub") as HTMLAnchorElement;
  page.href = RELEASES_PAGE;
  page.target = "_blank";
  page.rel = "noopener";
  host.append(again, page);

  // The Android app: GitHub's, checked against the one running.
  host.append(el("div", "update-sub", "Android app"));
  const mine = nativeVersion();
  const url = gh ? apkUrl(gh) : null;
  if (mine) host.append(el("div", "pop-note", `Android app running: ${mine || "?"}`));
  if (gh && url) {
    const fresh = newerApk(gh);
    if (mine) host.append(el("div", "pop-note", fresh ? `A newer Android app is on GitHub: ${gh.apkVersion}. Download it and install it over this one (projects stay).` : `You have the newest Android app (${gh.apkVersion ?? gh.version}).`));
    const a = el("a", fresh ? "pop-row primary-row" : "pop-row", mine && !fresh ? `Android app ${gh.apkVersion ?? gh.version} (APK) - download again` : `Android app ${gh.apkVersion ?? gh.version} (APK) - download`) as HTMLAnchorElement;
    a.href = url;
    a.setAttribute("download", "supergeometry.apk");
    host.append(a);
  } else if (gh !== undefined && !ghAsking) host.append(el("div", "pop-note", "The Android app is on GitHub's Releases page."));

  host.append(el("div", "update-sub", "Version and packages"));
  host.append(el("div", "pop-note", pkg ? `Running your own update package: ${pkg.name}, loaded ${new Date(pkg.loaded).toLocaleString()}.` : `Running version ${__APP_VERSION__}.`));
  if (pkg?.version) host.append(el("div", "pop-note", `Version in the package: ${pkg.version}`));
  const pick = el("button", "pop-row", pkgBusy ? `Loading the package… ${pkgBusy}` : "Load your own update package (.zip)…");
  pick.disabled = !!pkgBusy;
  pick.addEventListener("click", () => {
    if (!packagesSupported()) return ui.toast("This browser can't run an update package here (it needs the built app, over https or on localhost).", "error");
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".zip,application/zip";
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      pkgBusy = "0%";
      refresh();
      try {
        await loadPackage(file, (t) => ((pkgBusy = t), refresh()));
        ui.toast("Update package loaded: the app restarts in it.");
        await store.flush();
        setTimeout(() => location.reload(), 600);
      } catch (e) {
        pkgBusy = "";
        refresh();
        ui.toast(e instanceof Error ? e.message : String(e), "error");
      }
    });
    input.click();
  });
  host.append(pick);
  host.append(el("div", "pop-note", "A package is the app's built folder (dist) in a .zip - npm run package makes one, and each version on GitHub is one. It is kept on this device, in the installed app too, until a newer one replaces it."));
}

/** At the start (and twice a day): a newer version or Android app on GitHub - More pulses, NEW on its Update, and a word of it. */
export function watchGithub(ui: UI): void {
  const look = async () => {
    const l = await askGithub(true);
    const item = document.getElementById("m-update");
    const app = isNewer(l);
    const apk = newerApk(l);
    if (!app && !apk) {
      if (l && item && !item.querySelector(".new-badge") && !item.querySelector(".update-latest")) item.append(el("span", "menu-soon update-latest", "Latest version"));
      return;
    }
    document.body.classList.add("update-pending");
    item?.querySelector(".update-latest")?.remove();
    if (item && !item.querySelector(".new-badge")) item.append(el("span", "new-badge", "NEW"));
    ui.toast(app ? `Version ${l!.version} is on GitHub - More → Update to install it` : `A newer Android app (${l!.apkVersion}) is on GitHub - More → Update to download it`);
  };
  setTimeout(() => void look(), 8000);
  setInterval(() => void look(), 12 * 3600_000);
}
