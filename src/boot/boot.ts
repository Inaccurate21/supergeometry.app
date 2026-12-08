// The site's start page (what exquisite-eclair-ef47bf.netlify.app serves): the app itself comes from GitHub.
//
// The site keeps only this page, the service worker and the sync function, so it sends next to nothing (its
// monthly transfer is small). The first time, this page takes the newest update package from the fork's GitHub
// (the `updates` branch: latest.json and the .zip), keeps it on the device for public/sw.js, and reloads: from then
// on the app runs from the device - online or not - and new versions come from GitHub (More → Update).
// Asked for: "Netlify only for syncing projects, updates through GitHub, not to use up its transfer".

import { unzipSync } from "fflate";
import { META, PACKAGE, storePackage } from "../ui/packageStore";

const REPO = "Inaccurate21/supergeometry.app";
const RAW = `https://raw.githubusercontent.com/${REPO}/updates/`;
const RELEASES = `https://github.com/${REPO}/releases`;
const pl = (navigator.language || "").toLowerCase().startsWith("pl");
const t = (en: string, plText: string) => (pl ? plText : en);

const status = document.getElementById("boot-status")!;
const bar = document.getElementById("boot-bar") as HTMLElement;
const actions = document.getElementById("boot-actions")!;

function say(text: string, part?: number): void {
  status.textContent = text;
  if (part !== undefined) bar.style.width = `${Math.max(2, Math.min(100, part * 100))}%`;
}

function fail(text: string): void {
  say(text);
  bar.parentElement!.hidden = true;
  actions.replaceChildren();
  const again = document.createElement("button");
  again.textContent = t("Try again", "Spróbuj ponownie");
  again.onclick = () => location.reload();
  const gh = document.createElement("a");
  gh.href = RELEASES;
  gh.textContent = t("Versions on GitHub", "Wersje na GitHubie");
  gh.target = "_blank";
  gh.rel = "noopener";
  actions.append(again, gh);
}

/** The service worker controls this page (the page's next load comes from the device). */
async function controlled(): Promise<void> {
  if (navigator.serviceWorker.controller) return;
  await new Promise<void>((resolve) => {
    navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true });
    setTimeout(resolve, 4000);
  });
}

async function hasPackage(): Promise<boolean> {
  try {
    if (!(await caches.has(PACKAGE))) return false;
    return !!(await (await caches.open(PACKAGE)).match(new URL(META, location.href).href));
  } catch {
    return false;
  }
}

async function download(url: string, part: (got: number, total: number) => void): Promise<Uint8Array> {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok || !r.body) throw new Error(`${r.status}`);
  const total = Number(r.headers.get("content-length")) || 0;
  const reader = r.body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    part(got, total);
  }
  const out = new Uint8Array(got);
  let at = 0;
  for (const p of parts) out.set(p, at), (at += p.length);
  return out;
}

async function start(): Promise<void> {
  if (!("serviceWorker" in navigator) || !("caches" in window) || !window.isSecureContext) {
    return fail(t("This browser cannot keep the app. Open it in Chrome, Edge, Firefox or Safari.", "Ta przeglądarka nie może przechować aplikacji. Otwórz ją w Chrome, Edge, Firefoksie albo Safari."));
  }
  await navigator.serviceWorker.register("./sw.js");
  await navigator.serviceWorker.ready;

  if (await hasPackage()) {
    // The app is on the device already; this page came only because the load went past the service worker
    // (a forced reload, its first start). Once more through it - twice at most, then it is taken again.
    const tries = Number(sessionStorage.getItem("sg-boot-tries") || 0);
    if (tries < 2) {
      sessionStorage.setItem("sg-boot-tries", String(tries + 1));
      say(t("Starting…", "Uruchamianie…"), 1);
      await controlled();
      return location.reload();
    }
  }
  sessionStorage.removeItem("sg-boot-tries");

  say(t("Checking the newest version on GitHub…", "Sprawdzam najnowszą wersję na GitHubie…"), 0.02);
  let latest: { version: string; zip: string };
  try {
    const r = await fetch(`${RAW}latest.json?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) throw new Error(String(r.status));
    latest = await r.json();
    if (typeof latest.zip !== "string") throw new Error("latest.json");
  } catch {
    return fail(t("No connection to GitHub. The app is downloaded from there the first time - connect to the internet and try again.", "Brak połączenia z GitHubem. Za pierwszym razem aplikacja pobiera się stamtąd - połącz się z internetem i spróbuj ponownie."));
  }
  const name = t(`Downloading superGeometry ${latest.version} from GitHub`, `Pobieranie superGeometry ${latest.version} z GitHuba`);
  let zip: Uint8Array;
  try {
    zip = await download(RAW + latest.zip, (got, total) => say(`${name}… ${total ? `${Math.round((100 * got) / total)}%` : `${(got / 1048576).toFixed(1)} MB`}`, total ? 0.05 + (0.8 * got) / total : 0.4));
  } catch {
    return fail(t("The download stopped. Check the connection and try again.", "Pobieranie przerwane. Sprawdź połączenie i spróbuj ponownie."));
  }
  try {
    say(t("Installing…", "Instalowanie…"), 0.87);
    const entries = unzipSync(zip);
    await storePackage(entries, latest.zip, (p) => say(`${t("Installing…", "Instalowanie…")} ${p}`, 0.87 + 0.12 * (parseInt(p, 10) / 100 || 0)));
  } catch (err) {
    return fail(`${t("It could not be installed", "Nie udało się zainstalować")}: ${(err as Error).message}`);
  }
  say(t("Starting…", "Uruchamianie…"), 1);
  await controlled();
  location.reload();
}

start().catch((err) => fail(String((err as Error)?.message ?? err)));
