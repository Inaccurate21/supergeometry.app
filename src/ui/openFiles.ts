// Files opened from outside the app - a project or a model (.super, .step, .stl…) opened with it from the system, a
// file dropped on the window, one handed over by the Android app or by a second window of it - all open in a tab
// of the app that is running, never in a second copy of it. Asked for: "opening another project, a STEP and so on
// always in a tab of the program already open, not in several of it".
//
// One window at a time: a second window or browser tab of the app hands what it was opened with to the first and
// says so; "Use here" moves the app into it (the other saves and lets go, then this one starts afresh).

import { fileHandles, type FileHandle } from "../io/saveTarget";

/** Opens one file in a new tab (set by the app once it can). */
type Opener = (file: File) => Promise<void>;

let opener: Opener | null = null;
const waiting: File[] = [];

/** The app can open files now: those that came before it could go in first. */
export function setOpener(o: Opener): void {
  opener = o;
  void flush();
}

/** Files to open, each in a tab of its own. */
export function openFiles(files: File[]): void {
  waiting.push(...files);
  void flush();
}

let flushing = false;
async function flush(): Promise<void> {
  if (!opener || flushing) return;
  flushing = true;
  try {
    while (waiting.length) await opener(waiting.shift()!);
  } finally {
    flushing = false;
  }
}

/** The kinds of file a tab can be opened with. */
export const OPENABLE = /\.(super|tessel|json|step|stp|stl|obj|3mf|glb|gltf|brep|brp|fcstd|f3d|f3z|ifc|dxf|dwg|svg|3dm|kicad_pcb|x_b|x_t|xmt_bin|xmt_txt|sldprt|sldasm|ipt|iam|shapr|par|psm|jt|rvt|rfa|rte|rft)$/i;

/**
 * Files from the system: an installed app opened with a file (the browser's launch queue - one window, the files
 * coming to it), files dropped on the window, and the Android app's (it keeps them until the page takes them).
 */
export function watchOpenedFiles(): void {
  const lq = (window as unknown as { launchQueue?: { setConsumer(f: (p: { files?: { getFile(): Promise<File> }[] }) => void): void } }).launchQueue;
  lq?.setConsumer(async (p) => {
    const files: File[] = [];
    for (const h of p.files ?? []) {
      try {
        const f = await h.getFile();
        // (Its handle: a project opened so is saved back into it - File > Save.)
        if ((h as { kind?: string }).kind === "file") fileHandles.set(f, h as unknown as FileHandle);
        files.push(f);
      } catch {
        // (one that can't be read is left out)
      }
    }
    if (files.length) openFiles(files);
  });
  // Dropped on the window (not on a window of its own that takes files, such as a reference picture's).
  window.addEventListener("dragover", (e) => {
    if ([...(e.dataTransfer?.items ?? [])].some((i) => i.kind === "file")) e.preventDefault();
  });
  window.addEventListener("drop", (e) => {
    if (e.defaultPrevented) return;
    const files = [...(e.dataTransfer?.files ?? [])].filter((f) => OPENABLE.test(f.name));
    if (!files.length) return;
    e.preventDefault();
    openFiles(files);
  });
  // The Android app: a file opened with it (from Files, a download, an e-mail) waits there until it is asked for.
  const take = () => {
    const a = (window as unknown as { SGAndroid?: { takeFile?: () => string } }).SGAndroid;
    if (!a?.takeFile) return;
    for (;;) {
      let got: { name?: string; data?: string } | null = null;
      try {
        got = JSON.parse(a.takeFile() || "null") as { name?: string; data?: string } | null;
      } catch {
        got = null;
      }
      if (!got?.data) break;
      const bin = atob(got.data);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      openFiles([new File([bytes], got.name || "file")]);
    }
  };
  (window as unknown as { sgFilesWaiting?: () => void }).sgFilesWaiting = take;
  take();
}

// ------------------------------------------------------------ one window

const CHANNEL = "sg-one-window";
const me = Math.random().toString(36).slice(2);

interface OneWindowHost {
  /** Save everything now (another window takes over). */
  flush(): Promise<void>;
  /** Asked: keep working here, or not. */
  ask(title: string, note: string, choices: { id: string; label: string; primary?: boolean }[]): Promise<string | null>;
  toast(text: string): void;
}

/**
 * The app open in another window or tab already: what this one was opened with goes there, and this one stands
 * aside (with "Use here"). The one that took over last is the one that works; the others wait under a cover.
 */
export function oneWindow(host: OneWindowHost): void {
  if (typeof BroadcastChannel === "undefined") return;
  const ch = new BroadcastChannel(CHANNEL);
  let active = true;
  let cover: HTMLElement | null = null;
  const standAside = () => {
    if (!active) return;
    active = false;
    void host.flush();
    cover = document.createElement("div");
    cover.className = "one-window-cover";
    const box = document.createElement("div");
    box.className = "dialog";
    const t = document.createElement("div");
    t.className = "panel-title";
    t.textContent = "The app is open in another window";
    const n = document.createElement("div");
    n.className = "dialog-note";
    n.textContent = "It works in one window at a time: projects open in its tabs there. Your work is saved.";
    const go = document.createElement("button");
    go.className = "text-btn primary";
    go.textContent = "Use here";
    go.addEventListener("click", () => takeOver());
    box.append(t, n, go);
    cover.append(box);
    document.body.append(cover);
  };
  // Taking over: the other saves and steps aside, then this one starts afresh with what it saved.
  const takeOver = () => {
    ch.postMessage({ t: "take", from: me });
    setTimeout(() => location.reload(), 500);
  };
  ch.addEventListener("message", (e: MessageEvent) => {
    const m = e.data as { t: string; from: string; files?: File[] };
    if (!m || m.from === me) return;
    if (m.t === "hello" && active) ch.postMessage({ t: "here", from: me });
    else if (m.t === "take") standAside();
    else if (m.t === "open" && active && m.files?.length) {
      openFiles(m.files);
      host.toast(m.files.length === 1 ? `${m.files[0].name} opened here, in a tab` : `${m.files.length} files opened here, in tabs`);
    }
  });
  // Is another one open? Asked once at the start.
  let answered = false;
  const onHere = (e: MessageEvent) => {
    const m = e.data as { t: string; from: string };
    if (m?.t !== "here" || m.from === me || answered) return;
    answered = true;
    ch.removeEventListener("message", onHere);
    // What this one was opened with goes to it.
    const mine = waiting.splice(0);
    if (mine.length) ch.postMessage({ t: "open", from: me, files: mine });
    standAside();
    if (mine.length) {
      const t = cover?.querySelector(".dialog-note");
      if (t) t.textContent = "The file was opened in a tab of the app in the other window. This window can be closed.";
      try {
        window.close();
      } catch {
        // (a window the page did not open stays)
      }
    }
  };
  ch.addEventListener("message", onHere);
  ch.postMessage({ t: "hello", from: me });
  setTimeout(() => ch.removeEventListener("message", onHere), 1500);
}
