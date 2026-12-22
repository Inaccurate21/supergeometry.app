// Text → closed outline polylines (each glyph contour; holes come out as regions).
// Fonts (all free, SIL OFL / Apache-2.0) parsed with opentype.js (MIT); you can
// also import your own .ttf / .otf / .woff. A font is only needed while placing
// text: the outlines are what's kept.

import { parse, type Font } from "opentype.js";
import roboto from "@fontsource/roboto/files/roboto-latin-400-normal.woff?url";
import robotoSlab from "@fontsource/roboto-slab/files/roboto-slab-latin-400-normal.woff?url";
import robotoMono from "@fontsource/roboto-mono/files/roboto-mono-latin-400-normal.woff?url";
import oswald from "@fontsource/oswald/files/oswald-latin-400-normal.woff?url";
import bebas from "@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff?url";
import pacifico from "@fontsource/pacifico/files/pacifico-latin-400-normal.woff?url";
import type { SketchEntity, SketchText, Vec2 } from "../doc/types";
import { textOutlines, type TextAlign, type TextOpts } from "./textLayout";
import { uid } from "./edit";
import { textCurveId } from "./textItems";

/** The fonts to choose from (id → name, file). Imported ones are added at runtime. */
export const FONTS: { id: string; name: string; url?: string }[] = [
  { id: "roboto", name: "Sans", url: roboto },
  { id: "roboto-slab", name: "Serif", url: robotoSlab },
  { id: "roboto-mono", name: "Mono", url: robotoMono },
  { id: "oswald", name: "Narrow", url: oswald },
  { id: "bebas", name: "Bold caps", url: bebas },
  { id: "pacifico", name: "Script", url: pacifico },
];

const loaded = new Map<string, Promise<Font>>();
const STORE = "supergeometry.fonts.v1";

function loadFont(id: string): Promise<Font> {
  const hit = loaded.get(id);
  if (hit) return hit;
  const def = FONTS.find((f) => f.id === id) ?? FONTS[0];
  const p = fetch(def.url!)
    .then((r) => {
      if (!r.ok) throw new Error(`The font ${def.name} could not be loaded: check the connection and try again`);
      return r.arrayBuffer();
    })
    .then((b) => parse(b));
  loaded.set(def.id, p);
  // (Not loaded, the connection gone for a moment: asked for again the next time, not failed until the page is reloaded.)
  p.catch(() => loaded.get(def.id) === p && loaded.delete(def.id));
  return p;
}

/** Imported fonts, kept on this device (small ones; big ones last for this visit). */
(() => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? "[]") as { id: string; name: string; data: string }[];
    for (const f of saved) {
      const bytes = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0));
      FONTS.push({ id: f.id, name: f.name });
      loaded.set(f.id, Promise.resolve(parse(bytes.buffer)));
    }
  } catch {
    // nothing saved
  }
})();

/** Add a font file (.ttf / .otf / .woff); returns its id. */
export async function importFont(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const font = parse(buf); // throws for files it can't read
  const name = (font.names.fontFamily?.en ?? file.name.replace(/\.[^.]+$/, "")).slice(0, 24);
  const id = `user-${Date.now().toString(36)}`;
  FONTS.push({ id, name });
  loaded.set(id, Promise.resolve(font));
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    let bin = "";
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    saved.push({ id, name, data: btoa(bin) });
    localStorage.setItem(STORE, JSON.stringify(saved));
  } catch {
    // too big for this device's storage: it stays for this visit
  }
  return id;
}

/**
 * The last few texts laid out (at the origin): fitting the curves takes a
 * moment, and the preview asks again on every pointer move while placing.
 */
const recent = new Map<string, SketchEntity[]>();

/** A copy moved by d, with new ids (or, the curves of a text that can be opened again, named for it). */
function shifted(es: SketchEntity[], d: Vec2, item?: string): SketchEntity[] {
  const m = (p: Vec2): Vec2 => [p[0] + d[0], p[1] + d[1]];
  return es.map((e) => {
    const c = { ...e, id: item ? textCurveId(item, e.id) : uid() } as SketchEntity & Record<string, unknown>;
    for (const k of ["a", "b", "m", "center"] as const) if (Array.isArray(c[k])) c[k] = m(c[k] as Vec2);
    if (Array.isArray(c.points)) c.points = (c.points as Vec2[]).map(m);
    return c;
  });
}

/** Outline entities for `text` with its baseline-left at `at`, cap height ≈ size. */
export async function textEntities(text: string, at: Vec2, size: number, angle = 0, fontId = "roboto", align: TextAlign = "left", path?: Vec2[], opts: TextOpts = {}, item?: string): Promise<SketchEntity[]> {
  const name = (letter: number, n: number) => `${letter}-${n}`;
  // Along a curve: laid out on it where it is.
  if (path && path.length >= 2) return shifted(textOutlines(await loadFont(fontId), text, [0, 0], size, 0, align, path, opts, name), [0, 0], item);
  const key = [fontId, size, angle, align, opts.spacing ?? 0, text].join("|");
  let es = recent.get(key);
  if (!es) {
    es = textOutlines(await loadFont(fontId), text, [0, 0], size, angle, align, undefined, { spacing: opts.spacing }, name);
    recent.set(key, es);
    if (recent.size > 8) recent.delete(recent.keys().next().value!);
  }
  return shifted(es, at, item);
}

/** The curves of a text item as its words, font, size and place give them. */
export function textItemEntities(t: SketchText): Promise<SketchEntity[]> {
  return textEntities(t.text, t.at, t.size, (t.angle * Math.PI) / 180, t.font, t.align, undefined, {}, t.id);
}

/** Whether a font is on this device (one imported on another device is not: its text stays as its curves). */
export const hasFont = (id: string): boolean => FONTS.some((f) => f.id === id);
