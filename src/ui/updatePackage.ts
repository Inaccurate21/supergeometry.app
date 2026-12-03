// The update window's own part (More → Update): the version running, an own update package (./package.ts) to load
// in its place or take away, and the Android app. (It was in Settings → App → Updates: asked for in one place, the
// window that updates.)

import { settings } from "../settings";
import type { DocStore } from "../doc/store";
import { androidInfo } from "../diagnostics";
import { loadPackage, packageInUse, packagesSupported, removePackage, type PackageInfo } from "./package";
import type { UI } from "./ui";
import { el } from "./ui";
import { apkUrl, installFromGithub, isNewer, latestOnGithub, notesOf, RELEASES_PAGE, type GithubLatest } from "./githubUpdate";

let pkg: PackageInfo | null = null;
let apkLatest: { versionCode: number; versionName: string } | null = null;
let pkgBusy = "";
let asked = false;
/** What GitHub said (undefined: not asked yet; null: could not be asked), and a download under way. */
let gh: GithubLatest | null | undefined;
let ghBusy = "";
let ghAsking = false;

/** What is known of the package in use and the Android app on the site (asked once). */
export async function readPackageState(): Promise<void> {
  if (asked) return;
  asked = true;
  const [p, a] = await Promise.all([
    packageInUse().catch(() => null),
    fetch("./apk.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ]);
  pkg = p;
  apkLatest = a;
}

/** The package and Android rows, into `host` (drawn again by `refresh`). */
export function packageSection(host: HTMLElement, ui: UI, store: DocStore, refresh: () => void): void {
  // GitHub: the newest version there, what it brings, and Download and install (a browser and the Android app alike).
  host.append(el("div", "update-sub", "Updates from GitHub"));
  const ask = async () => {
    ghAsking = true;
    refresh();
    gh = await latestOnGithub();
    ghAsking = false;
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
      go.addEventListener("click", async () => {
        ghBusy = "0%";
        refresh();
        try {
          await store.flush();
          await installFromGithub(gh!, (t) => ((ghBusy = t), refresh()));
          ui.toast(`Version ${gh!.version} installed: the app restarts in it.`);
          setTimeout(() => location.reload(), 600);
        } catch (e) {
          ghBusy = "";
          refresh();
          ui.toast(e instanceof Error ? e.message : String(e), "error");
        }
      });
      host.append(go);
      const apk = apkUrl(gh);
      if (apk && "SGAndroid" in window) {
        const a = el("a", "pop-row", `Android app ${gh.apkVersion ?? gh.version} (APK) - download`) as HTMLAnchorElement;
        a.href = apk;
        a.setAttribute("download", "supergeometry.apk");
        host.append(a);
      }
    }
  }
  const again = el("button", "pop-row", "Check for updates");
  again.disabled = ghAsking;
  again.addEventListener("click", () => void ask());
  const page = el("a", "pop-row", "Releases on GitHub") as HTMLAnchorElement;
  page.href = RELEASES_PAGE;
  page.target = "_blank";
  page.rel = "noopener";
  host.append(again, page);
  host.append(el("div", "update-sub", "Version and packages"));
  host.append(el("div", "pop-note", pkg ? `Running your own update package: ${pkg.name}, loaded ${new Date(pkg.loaded).toLocaleString()}.` : `Running the site's version ${__APP_VERSION__}.`));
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
  if (pkg) {
    const back = el("button", "pop-row", "Remove the package (back to the site's version)");
    back.addEventListener("click", async () => {
      await removePackage(settings.value.offline);
      await store.flush();
      location.reload();
    });
    host.append(back);
  }
  // The Android app: its download, and in it whether a newer one is out.
  const native = androidInfo();
  const apk = el("a", "pop-row", native ? `Android app ${String(native.versionName ?? "")} - download again` : "Android app (APK) - download") as HTMLAnchorElement;
  apk.href = "./supergeometry.apk";
  apk.setAttribute("download", "supergeometry.apk");
  host.append(apk);
  if (apkLatest) host.append(el("div", "pop-note", native && Number(native.versionCode) < apkLatest.versionCode ? `A newer Android app is out: ${apkLatest.versionName}. Download it above and install it over this one (projects stay).` : `Android app on the site: ${apkLatest.versionName}`));
  host.append(el("div", "pop-note", "A package is the app's built folder (dist) in a .zip - npm run package makes one. It replaces the version from the site on this device, in the installed app too, until it is removed (More → Update also goes back to the site's)."));
}

/** At the start (and twice a day): a newer version on GitHub - More pulses, NEW on its Update, and a word of it. */
export function watchGithub(ui: UI): void {
  const look = async () => {
    const l = await latestOnGithub();
    if (l !== null) gh = l;
    if (!isNewer(l)) return;
    document.body.classList.add("update-pending");
    const item = document.getElementById("m-update");
    if (item && !item.querySelector(".new-badge")) item.append(el("span", "new-badge", "NEW"));
    ui.toast(`Version ${l!.version} is on GitHub - More → Update to install it`);
  };
  setTimeout(() => void look(), 8000);
  setInterval(() => void look(), 12 * 3600_000);
}
