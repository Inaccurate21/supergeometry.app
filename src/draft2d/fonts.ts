/**
 * 2D design's fonts: the usual drawing faces, and fonts of one's own (a .ttf / .otf / .woff file read once, kept in
 * this browser and registered by its name, so a text set in it shows in every drawing here).
 */

const KEY = "sg.d2.fonts";

/** Faces any device has (or falls back from): the name shown, the family asked for. */
export const BUILTIN_FONTS: [string, string][] = [
  ["Drafting (ISO)", ""],
  ["Sans serif", "Arial"],
  ["Narrow", "Arial Narrow"],
  ["Serif", "Times New Roman"],
  ["Monospace", "Courier New"],
  ["Rounded", "Verdana"],
];

interface Own {
  name: string;
  data: string;
}

const read = (): Own[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.name === "string" && typeof x.data === "string") : [];
  } catch {
    return [];
  }
};

const registered = new Set<string>();
const register = (o: Own) => {
  if (registered.has(o.name) || typeof FontFace === "undefined") return;
  try {
    const face = new FontFace(o.name, `url(${o.data})`);
    void face.load().then((f) => (document.fonts as unknown as { add(f: FontFace): void }).add(f)).catch(() => {});
    registered.add(o.name);
  } catch {
    // (A file the browser can't read as a font: left out.)
  }
};

/** The fonts of one's own, registered for use (once). */
export function ownFonts(): string[] {
  const list = read();
  list.forEach(register);
  return list.map((o) => o.name);
}

/** A font file added: its name (from the file's), or null when it couldn't be kept. */
export async function addFontFile(file: File): Promise<string | null> {
  const data = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
  const name = file.name.replace(/\.(ttf|otf|woff2?)$/i, "").replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 40) || "Font";
  const list = read().filter((o) => o.name !== name);
  list.push({ name, data });
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    return null;
  }
  register({ name, data });
  return name;
}

/** Ask for a font file; its name once added. */
export function pickFontFile(): Promise<string | null> {
  return new Promise((resolve) => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = ".ttf,.otf,.woff,.woff2,font/*";
    i.addEventListener("change", async () => {
      const f = i.files?.[0];
      resolve(f ? await addFontFile(f) : null);
    });
    i.click();
  });
}
