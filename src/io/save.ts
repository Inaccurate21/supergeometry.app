// A made file handed to the device: saved where the person chooses, in the system's own "Save as" window where there
// is one to use (Drive and the other places the device knows are in it), else downloaded as ever.

import { tr } from "../i18n";

/** The browser's window for choosing where a file is saved (File System Access), as far as it is used here. */
export type SavePicker = (o: { suggestedName: string }) => Promise<{ createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void> }> }>;

/**
 * The file written where the person chose in the system's window. "saved": written. "closed": they shut the window
 * - nothing is saved, and nothing is downloaded behind their back. "no": the window could not be used (the browser
 * refused it: too long since the tap, or no such thing after all) - the caller downloads it the plain way.
 */
export async function saveWhere(blob: Blob, name: string, picker: SavePicker): Promise<"saved" | "closed" | "late" | "no"> {
  let handle;
  try {
    handle = await picker({ suggestedName: name });
  } catch (err) {
    const why = (err as Error)?.name;
    // ("late": the file took a while to make, and the browser only opens the window straight after a tap.)
    return why === "AbortError" ? "closed" : why === "SecurityError" || why === "NotAllowedError" ? "late" : "no";
  }
  try {
    const w = await handle.createWritable();
    await w.write(blob);
    await w.close();
    return "saved";
  } catch {
    // (Chosen, and then it could not be written: the plain way, so the file is not lost.)
    return "no";
  }
}

/** The plain way: the browser's own download, into its downloads folder. */
export function plainDownload(blob: Blob, name: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/**
 * The file was made too long after the tap for the browser to open its window: one more tap, on "Save as…", does.
 * "Download" puts it in the downloads folder as before.
 */
function askAgain(blob: Blob, name: string, picker: SavePicker): void {
  document.querySelector(".save-again")?.remove();
  const bar = document.createElement("div");
  bar.className = "save-again";
  const t = document.createElement("span");
  t.textContent = tr("{0} is ready").replace("{0}", name);
  const go = document.createElement("button");
  go.className = "text-btn primary";
  go.textContent = "Save as…";
  const dl = document.createElement("button");
  dl.className = "text-btn";
  dl.textContent = "Download";
  const x = document.createElement("button");
  x.className = "text-btn";
  x.textContent = "×";
  x.title = "Close";
  bar.append(t, go, dl, x);
  document.body.append(bar);
  const gone = setTimeout(() => bar.remove(), 60000);
  const close = () => (clearTimeout(gone), bar.remove());
  go.addEventListener("click", () => {
    close();
    void saveWhere(blob, name, picker).then((how) => (how === "no" || how === "late") && plainDownload(blob, name));
  });
  dl.addEventListener("click", () => (close(), plainDownload(blob, name)));
  x.addEventListener("click", close);
}

/**
 * Save a made file: asked where, in the system's own "Save as" window, where the browser has one (Chrome and Edge on
 * a computer, Chrome on Android - Drive among its places), so an STL or STEP goes where it is wanted and not always
 * into Downloads. Closing the window saves nothing. Where the browser has no such window (Firefox, Safari), a
 * download as before - the browser's own setting "Always ask where to save files" asks there. (The Android app asks
 * with its own window: android.ts.)
 */
export function saveFile(blob: Blob, name: string): void {
  const picker = (window as unknown as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
  const native = (window as unknown as { SGAndroid?: unknown }).SGAndroid;
  if (!native && typeof picker === "function") {
    const p = picker.bind(window);
    void saveWhere(blob, name, p).then((how) => (how === "late" ? askAgain(blob, name, p) : how === "no" && plainDownload(blob, name)));
    return;
  }
  plainDownload(blob, name);
}
