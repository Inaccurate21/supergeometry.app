// Send to slicer: the bodies as a file for the slicer (the exact model as STEP, or a 3MF), handed straight to the program that prints them.
// - In the Android app: to the app picked from the system's list (remembered: the next file goes straight there).
// - In a browser that shares files (Chrome on Windows, Safari, Edge…): the system's share sheet.
// - Else: downloaded, named after the project - a browser can't start a program on the computer by itself.

/** What the Android app adds for this (android/…/MainActivity.java). */
export interface ShareBridge {
  shareFile(name: string, mime: string, base64: string, pkg: string): boolean;
  shareTarget(): string;
  forgetShareTarget(): void;
}

export type SlicerFormat = "step" | "3mf";
export type SentHow = "app" | "list" | "share" | "download" | "cancelled" | "needsTap";

export const SLICER_MIME: Record<SlicerFormat, string> = { step: "model/step", "3mf": "model/3mf" };

export const shareBridge = (): ShareBridge | null => {
  const b = (globalThis as { SGAndroid?: Partial<ShareBridge> }).SGAndroid;
  return b && typeof b.shareFile === "function" && typeof b.shareTarget === "function" ? (b as ShareBridge) : null;
};

/** The app the last file went to, in the Android app ({pkg, label}); null: none yet, or not the Android app. */
export function lastSlicer(bridge = shareBridge()): { pkg: string; label: string } | null {
  if (!bridge) return null;
  try {
    const o = JSON.parse(bridge.shareTarget() || "{}") as { pkg?: string; label?: string };
    return o.pkg ? { pkg: o.pkg, label: o.label || o.pkg } : null;
  } catch {
    return null;
  }
}

async function base64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * The file sent: to the app chosen last time (`ask` false and one was chosen), else the list to choose from; in a
 * browser shared, else downloaded (`download` does that). Says how it went.
 */
export async function sendFile(blob: Blob, name: string, format: SlicerFormat, opts: { ask: boolean; download: (b: Blob, n: string) => void; bridge?: ShareBridge | null; noRetry?: boolean }): Promise<SentHow> {
  const bridge = opts.bridge === undefined ? shareBridge() : opts.bridge;
  const mime = SLICER_MIME[format];
  if (bridge) {
    const last = opts.ask ? null : lastSlicer(bridge);
    if (!bridge.shareFile(name, mime, await base64(blob), last?.pkg ?? "")) throw new Error("the file could not be handed to another app");
    return last ? "app" : "list";
  }
  const file = new File([blob], name, { type: mime });
  let shares = false;
  try {
    shares = typeof navigator !== "undefined" && typeof navigator.share === "function" && !!navigator.canShare?.({ files: [file] });
  } catch {
    shares = false;
  }
  if (shares) {
    try {
      await navigator.share({ files: [file], title: name });
      return "share";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
      // The file took longer to make than the browser counts the tap for ("not allowed", said as a permission): a
      // tap again shares it (shareNow, in that tap).
      if ((e as Error).name === "NotAllowedError" && !opts.noRetry) return "needsTap";
      // (Refused otherwise: downloaded.)
    }
  }
  opts.download(blob, name);
  return "download";
}

/** The file shared in this tap (a button's own click): false where the browser can't share it. */
export function shareNow(blob: Blob, name: string, format: SlicerFormat): Promise<SentHow> {
  const file = new File([blob], name, { type: SLICER_MIME[format] });
  if (typeof navigator.share !== "function") return Promise.resolve("download");
  return navigator.share({ files: [file], title: name }).then(
    () => "share" as const,
    (e) => ((e as Error).name === "AbortError" ? ("cancelled" as const) : ("download" as const)),
  );
}
