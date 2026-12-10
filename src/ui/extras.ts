import { settings, type Settings } from "../settings";
import { tr } from "../i18n";
import { keepProject, libraryEntries, projectText, newProjectId } from "../doc/library";
import { saveFile } from "../io/save";
import { pickFile } from "../io/insert";
import type { SavedView } from "../doc/types";
import type { ToolItem } from "./ui";

/**
 * Smaller things that make the app easier to live with: every project kept in one file and brought back from it,
 * the model shown with nothing round it (presenting), tools started by saying their name, and workspaces - sets of
 * bars and ribbon, switched in a tap.
 */

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

// ------------------------------------------------------------ backup

interface BackupFile {
  kind: "supergeometry-backup";
  version: 1;
  made: number;
  app: string;
  projects: { id: string; name: string; modified: number; thumb?: string; text: string }[];
}

/** Every project on this device in one file (its name says the day). */
export async function backupAll(toast: (s: string, k?: "error") => void): Promise<void> {
  const list = await libraryEntries();
  const projects: BackupFile["projects"] = [];
  for (const e of list) {
    const text = await projectText(e.id);
    if (text) projects.push({ id: e.id, name: e.name, modified: e.modified, thumb: e.thumb, text });
  }
  if (!projects.length) return toast(tr("No projects on this device to back up yet"));
  const file: BackupFile = { kind: "supergeometry-backup", version: 1, made: Date.now(), app: __APP_VERSION__, projects };
  const day = new Date().toISOString().slice(0, 10);
  saveFile(new Blob([JSON.stringify(file)], { type: "application/json" }), `supergeometry-backup-${day}.sgbackup`);
  toast(`${tr("Backed up")}: ${projects.length} ${tr(projects.length === 1 ? "project" : "projects")}`);
}

/**
 * Projects brought back from a backup: one not on this device is added as it was; one that is, and is the same age
 * or newer here, is left alone; one older here gets the backup's copy beside it (its name marked), nothing written over.
 */
export async function restoreAll(toast: (s: string, k?: "error") => void, done: () => void): Promise<void> {
  const f = await pickFile(".sgbackup,.json,application/json");
  if (!f) return;
  let data: BackupFile;
  try {
    data = JSON.parse(await f.text());
    if (data?.kind !== "supergeometry-backup" || !Array.isArray(data.projects)) throw new Error("not a backup");
  } catch {
    return toast(tr("That file is not a superGeometry.app backup"), "error");
  }
  const here = new Map((await libraryEntries()).map((e) => [e.id, e]));
  let added = 0;
  let kept = 0;
  for (const p of data.projects) {
    if (typeof p.text !== "string" || !p.text) continue;
    const mine = here.get(p.id);
    if (mine && mine.modified >= p.modified) {
      kept++;
      continue;
    }
    const ok = mine ? await keepProject(newProjectId(), `${p.name} (${tr("from backup")})`, p.text, p.thumb) : await keepProject(p.id, p.name, p.text, p.thumb);
    if (!ok) return toast(tr("The device's storage is full: some projects were not brought back"), "error");
    added++;
  }
  toast(`${tr("Brought back")}: ${added} · ${tr("already here")}: ${kept}`);
  done();
}

// ------------------------------------------------------------ presenting

export interface PresentHost {
  views(): SavedView[];
  restore(v: SavedView): void;
  orbit(dx: number): void;
  fit(): void;
}

let presenting: (() => void) | null = null;

/**
 * Presenting: the model alone on the screen - no bars, no menus. A few buttons at the bottom (they fade while the
 * pointer is still): the saved views one after another, turning slowly round the model, and out (Esc too).
 */
export function present(host: PresentHost): void {
  if (presenting) return presenting();
  document.body.classList.add("presenting");
  const bar = h("div", "present-bar");
  const views = host.views();
  let at = -1;
  let spin = !views.length;
  let raf = 0;
  const go = (d: number) => {
    if (!views.length) return host.fit();
    at = (at + d + views.length) % views.length;
    spin = false;
    paint();
    host.restore(views[at]);
  };
  const turn = () => {
    if (spin) host.orbit(0.9);
    raf = requestAnimationFrame(turn);
  };
  const btn = (text: string, title: string, run: () => void) => {
    const b = h("button", "present-btn", text);
    b.type = "button";
    b.title = tr(title);
    b.addEventListener("click", (e) => (e.stopPropagation(), run()));
    return b;
  };
  const name = h("span", "present-name");
  const spinBtn = btn("⟳", "Turn round the model", () => ((spin = !spin), paint()));
  const paint = () => {
    name.textContent = at >= 0 ? `${views[at].name} · ${at + 1}/${views.length}` : views.length ? `${views.length} ${tr("saved views")}` : tr("No saved views: turning");
    spinBtn.classList.toggle("on", spin);
  };
  bar.append(btn("◀", "The view before", () => go(-1)), name, btn("▶", "The next view", () => go(1)), spinBtn, btn("✕", "Stop presenting (Esc)", () => stop()));
  document.body.append(bar);
  paint();
  raf = requestAnimationFrame(turn);
  let idle = 0;
  const wake = () => {
    bar.classList.remove("faded");
    clearTimeout(idle);
    idle = window.setTimeout(() => bar.classList.add("faded"), 2500);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape") (e.preventDefault(), e.stopPropagation(), stop());
    else if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") (e.preventDefault(), go(1));
    else if (e.key === "ArrowLeft" || e.key === "PageUp") (e.preventDefault(), go(-1));
  };
  addEventListener("pointermove", wake);
  addEventListener("keydown", key, true);
  wake();
  const stop = () => {
    cancelAnimationFrame(raf);
    clearTimeout(idle);
    removeEventListener("pointermove", wake);
    removeEventListener("keydown", key, true);
    bar.remove();
    document.body.classList.remove("presenting");
    presenting = null;
  };
  presenting = stop;
  // (Full screen too, where the browser lets it be.)
  void document.documentElement.requestFullscreen?.().catch(() => undefined);
}

// ------------------------------------------------------------ voice

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>; resultIndex: number }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  stop(): void;
}

export interface VoiceHost {
  tools(): ToolItem[];
  toast(s: string, k?: "error"): void;
  /** Words that are not a tool's name: undo, done... (said in English or in the app's language). */
  words(): Record<string, () => void>;
}

let listening: Recognition | null = null;

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** How many letters apart two words are (to forgive a word heard a little wrong). */
function apart(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
}

/** The tool a phrase names: its name in English or as shown, whole, or near enough. */
export function toolForPhrase(phrase: string, tools: ToolItem[]): ToolItem | null {
  const said = plain(phrase);
  if (!said) return null;
  let best: { it: ToolItem; d: number } | null = null;
  const walk = (its: ToolItem[]) => {
    for (const it of its) {
      if (it.children?.length) walk(it.children);
      if (!it.run || it.disabled || !it.label || it.id.startsWith("---")) continue;
      for (const n of new Set([plain(it.label), plain(tr(it.label)), ...(it.short ? [plain(it.short), plain(tr(it.short))] : [])])) {
        if (!n) continue;
        const d = said === n ? 0 : said.endsWith(` ${n}`) || said.startsWith(`${n} `) ? 0.5 : apart(said, n) / Math.max(4, n.length);
        if (!best || d < best.d) best = { it, d };
      }
    }
  };
  walk(tools);
  const b = best as { it: ToolItem; d: number } | null;
  return b && b.d <= 0.25 ? b.it : null;
}

export function voiceAvailable(): boolean {
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return !!(w.SpeechRecognition ?? w.webkitSpeechRecognition);
}

/** Listening (a tap again stops it): each phrase heard starts the tool it names, or says it heard no tool's name. */
export function toggleVoice(host: VoiceHost): boolean {
  if (listening) {
    const l = listening;
    listening = null;
    l.stop();
    document.body.classList.remove("voice-on");
    host.toast(tr("Voice commands off"));
    return false;
  }
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const Make = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Make) {
    host.toast(tr("This browser cannot listen for speech (Chrome, Edge and Safari can)"), "error");
    return false;
  }
  const r = new Make();
  r.lang = document.documentElement.lang === "pl" || /^pl/i.test(navigator.language) ? "pl-PL" : navigator.language || "en-US";
  r.continuous = true;
  r.interimResults = false;
  r.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      if (!res.isFinal) continue;
      const phrase = res[0].transcript;
      const words = host.words();
      const said = plain(phrase);
      const own = Object.keys(words).find((k) => plain(k) === said || plain(tr(k)) === said);
      if (own) {
        host.toast(`🎙 ${tr(own)}`);
        words[own]();
        continue;
      }
      const it = toolForPhrase(phrase, host.tools());
      if (it) {
        host.toast(`🎙 ${tr(it.label)}`);
        it.run!();
      } else host.toast(`🎙 "${phrase}" - ${tr("no tool by that name")}`);
    }
  };
  r.onerror = (e) => {
    if (e.error === "not-allowed") host.toast(tr("The microphone is not allowed for this page"), "error");
  };
  // (It stops by itself after a while of silence: started again while it is meant to be on.)
  r.onend = () => {
    if (listening === r)
      try {
        r.start();
      } catch {
        listening = null;
        document.body.classList.remove("voice-on");
      }
  };
  try {
    r.start();
  } catch {
    host.toast(tr("This browser cannot listen for speech (Chrome, Edge and Safari can)"), "error");
    return false;
  }
  listening = r;
  document.body.classList.add("voice-on");
  host.toast(tr("Listening: say a tool's name (Extrude, Fillet…), or undo, done, cancel"));
  return true;
}

// ------------------------------------------------------------ workspaces

/** What a workspace holds: the bars, the ribbon, the wheel - not the rest of the settings. */
export const WORKSPACE_KEYS = [
  "barTools",
  "barToolsRight",
  "barRows",
  "barWide",
  "barTop",
  "leftRailOrder",
  "leftRailHide",
  "rightRailOrder",
  "rightRailHide",
  "topBarOrder",
  "topBarHide",
  "radialTools",
  "ribbon",
  "ribbonSize",
  "ribbonLabels",
  "ribbonPer",
  "ribbonFold",
  "ribbonTabs",
  "ribbonSketch",
  "ribbonPins",
  "ribbonCustom",
  "ribbonFavs",
  "ribbonFavsEvery",
  "ribbonCaps",
  "ribbonHoverTabs",
  "leftRailShift",
  "rightRailShift",
  "winSizes",
  "barsUnlocked",
  "leftRailZoom",
  "rightRailZoom",
  "leftRailLabels",
  "rightRailLabels",
  "leftRailCols",
  "rightRailCols",
  "leftRailAt",
  "rightRailAt",
  "leftRailExtra",
  "rightRailExtra",
  "topBarExtra",
  "topBarZoom",
  "topBarCompact",
  "ownBars",
] as const satisfies readonly (keyof Settings)[];

export type Workspace = { name: string; data: Partial<Settings> };

/** Workspaces to start from: each a set of your own tools on the bar (and the ribbon for the one that wants it). */
const PRESETS: Workspace[] = [
  { name: "As it came", data: {} },
  { name: "3D printing", data: { barTools: ["create/printOrient", "create/printSplit", "create/supports", "create/hinge", "create/knurl"], barToolsRight: [] } },
  { name: "Mechanical", data: { barTools: ["create/gear", "create/pulley", "create/stdPart", "create/bolt", "create/fits", "create/hole", "create/threadC"], barToolsRight: [] } },
  { name: "Ribbon (desktop)", data: { ribbon: true, ribbonSize: 2, ribbonLabels: true } },
  { name: "Ribbon, small (tablet)", data: { ribbon: true, ribbonSize: 1, ribbonLabels: false } },
];

const DEFAULTS: Partial<Settings> = {
  barTools: [],
  barToolsRight: [],
  barRows: 1,
  barWide: false,
  barTop: false,
  leftRailOrder: [],
  leftRailHide: [],
  rightRailOrder: [],
  rightRailHide: [],
  topBarOrder: [],
  topBarHide: [],
  radialTools: [],
  ribbon: false,
  ribbonSize: 2,
  ribbonLabels: true,
  ribbonPer: 0,
  ribbonFold: false,
  ribbonTabs: [],
  ribbonSketch: [],
  ribbonPins: {},
  ribbonCustom: [],
  ribbonFavs: [],
  ribbonFavsEvery: true,
  ribbonCaps: true,
  ribbonHoverTabs: false,
  leftRailShift: 0,
  rightRailShift: 0,
  winSizes: {},
  barsUnlocked: false,
  leftRailZoom: 1,
  rightRailZoom: 1,
  leftRailLabels: true,
  rightRailLabels: true,
  leftRailCols: 1,
  rightRailCols: 1,
  leftRailAt: [],
  rightRailAt: [],
  leftRailExtra: [],
  rightRailExtra: [],
  topBarExtra: [],
  topBarZoom: 1,
  topBarCompact: false,
  ownBars: [],
};

function snapshot(): Partial<Settings> {
  const s = settings.value as unknown as Record<string, unknown>;
  return Object.fromEntries(WORKSPACE_KEYS.map((k) => [k, JSON.parse(JSON.stringify(s[k] ?? null))])) as Partial<Settings>;
}

function use(w: Workspace, apply: () => void): void {
  const all = { ...DEFAULTS, ...w.data } as Record<string, unknown>;
  for (const k of WORKSPACE_KEYS) if (k in all && all[k] !== undefined) settings.set(k, all[k] as never);
  settings.set("workspace", w.name);
  apply();
}

/** The workspaces window: yours and the ones to start from - use one, save the bars as they are now under a name, remove one. */
export function workspaces(apply: () => void): void {
  document.querySelector(".bars-cfg-back")?.remove();
  const back = h("div", "bar-cfg-back bars-cfg-back");
  back.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    if (e.target === back) back.remove();
  });
  const panel = h("div", "radial-pick radial-look bars-cfg");
  panel.addEventListener("pointerdown", (e) => e.stopPropagation());
  back.append(panel);
  document.body.append(back);
  const draw = () => {
    panel.replaceChildren();
    const head = h("div", "radial-pick-head");
    head.append(h("div", "radial-look-title", tr("Workspaces")));
    const done = h("button", "text-btn primary", tr("Done"));
    done.addEventListener("click", () => back.remove());
    head.append(done);
    const body = h("div", "radial-pick-list");
    panel.append(head, body);
    const mine = settings.value.workspaces as Workspace[];
    const now = settings.value.workspace;
    const row = (w: Workspace, own: boolean) => {
      const r = h("div", "radial-look-row bars-cfg-row");
      r.append(h("span", `radial-look-name${w.name === now ? " ws-now" : ""}`, (w.name === now ? "● " : "") + (own ? w.name : tr(w.name))));
      const go = h("button", "text-btn", tr("Use"));
      go.addEventListener("click", () => (use(w, apply), draw()));
      r.append(go);
      if (own) {
        const save = h("button", "text-btn bars-cfg-mv", "⤓");
        save.title = tr("Keep the bars as they are now in this workspace");
        save.addEventListener("click", () => (settings.set("workspaces", mine.map((x) => (x.name === w.name ? { name: x.name, data: snapshot() } : x))), draw()));
        const del = h("button", "text-btn bars-cfg-mv", "✕");
        del.title = tr("Remove the workspace");
        del.addEventListener("click", () => (settings.set("workspaces", mine.filter((x) => x.name !== w.name)), draw()));
        r.append(save, del);
      }
      return r;
    };
    body.append(h("div", "radial-pick-group", tr("Yours")));
    if (!mine.length) body.append(h("div", "radial-look-note", tr("None yet: set the bars and the ribbon as you like, then keep them here under a name.")));
    for (const w of mine) body.append(row(w, true));
    const add = h("div", "radial-look-row bars-cfg-row");
    const input = h("input", "rb-cfg-name") as HTMLInputElement;
    input.placeholder = tr("Name, e.g. Printing");
    const keep = h("button", "text-btn", tr("Keep the bars as they are now"));
    keep.addEventListener("click", () => {
      const name = input.value.trim();
      if (!name) return input.focus();
      settings.set("workspaces", [...mine.filter((x) => x.name !== name), { name, data: snapshot() }]);
      settings.set("workspace", name);
      draw();
    });
    add.append(input, keep);
    body.append(add);
    body.append(h("div", "radial-pick-group", tr("To start from")));
    for (const w of PRESETS) body.append(row(w, false));
    body.append(h("div", "radial-look-note", tr("A workspace holds the bars (your tools on them, which buttons the side and top bars show), the ribbon and the wheel's tools. Switching never changes your model or the other settings.")));
  };
  draw();
}
