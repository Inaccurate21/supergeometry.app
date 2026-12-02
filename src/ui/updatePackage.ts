// The update window's own part (More → Update): the version running, an own update package (./package.ts) to load
// in its place or take away, and the Android app. (It was in Settings → App → Updates: asked for in one place, the
// window that updates.)

import { settings } from "../settings";
import type { DocStore } from "../doc/store";
import { androidInfo } from "../diagnostics";
import { loadPackage, packageInUse, packagesSupported, removePackage, type PackageInfo } from "./package";
import type { UI } from "./ui";
import { el } from "./ui";

let pkg: PackageInfo | null = null;
let apkLatest: { versionCode: number; versionName: string } | null = null;
let pkgBusy = "";
let asked = false;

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
