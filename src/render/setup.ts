// Render's settings and shots, with nothing of the page in them (tested on their own).
//
// - Prefs: how pictures are made (size, quality, light, backdrop, lens…), kept in Settings between projects.
// - Shots: places for the camera kept in the project (doc.render.shots) - the view as it was, or a standard view
//   with the model fitted in - rendered one by one or all the picked ones at once.
// - Looks: a body's look in pictures (doc.render.looks), over its material.

import type { ProjectDoc, RenderLook, RenderShot, SavedView, Vec3 } from "../doc/types";
import { LIGHTS, type Backdrop, type Finish, type Lighting, type RenderStyle } from "../view/render";

export interface RenderPrefs {
  size: string;
  width: number;
  height: number;
  quality: string;
  /** Ray traced (slower: true reflections, glass, shadows and corners) instead of the quick raster passes. */
  raytrace?: boolean;
  style: RenderStyle;
  finish: Finish;
  backdrop: Backdrop;
  background: string;
  background2: string;
  floor: boolean;
  reflection: number;
  /** The lens, mm; 0: as the view. */
  lens: number;
  /** Flat (no perspective), perspective, or as the view / the shot. */
  projection: "view" | "perspective" | "flat";
  aperture: number;
  focus: number;
  /** The picture as the view has it ("exact"), or the model fitted in it. */
  framing: "exact" | "fit";
  margin: number;
  light: string;
  sunAzimuth: number;
  sunElevation: number;
  softness: number;
  sunPower: number;
  skyPower: number;
  roomPower: number;
  sunColor: string;
  exposure: number;
  withCamera: boolean;
  format: "png" | "jpeg" | "webp";
  jpegQuality: number;
  /** File names: "{project} - {shot}", with the date too, or a number. */
  naming: "shot" | "shotDate" | "number";
  caption: boolean;
  captionText: string;
  /** Pictures kept in the project's gallery on this device. */
  keep: boolean;
  turnFrames: number;
  turnDegrees: number;
  turnFps: number;
  turnVideo: boolean;
  turnZip: boolean;
  /** The frame of the picture drawn on the view. */
  frame: boolean;
  /** The picture being made: shown big, small, or not at all. */
  preview: "large" | "small" | "off";
  /** Which part of the studio's card is open. */
  tab: string;
}

export const RENDER_DEFAULTS: RenderPrefs = {
  size: "fhd",
  width: 1920,
  height: 1080,
  quality: "good",
  style: "photo",
  finish: "auto",
  backdrop: "studio",
  background: "#eef0f3",
  background2: "#9aa1ab",
  floor: true,
  reflection: 0,
  lens: 0,
  projection: "view",
  aperture: 0,
  focus: 0,
  framing: "exact",
  margin: 0.12,
  light: "studio",
  ...LIGHTS[0].light,
  exposure: 1,
  withCamera: true,
  format: "png",
  jpegQuality: 0.92,
  naming: "shot",
  caption: false,
  captionText: "",
  keep: true,
  turnFrames: 36,
  turnDegrees: 360,
  turnFps: 24,
  turnVideo: true,
  turnZip: false,
  frame: true,
  preview: "large",
  tab: "picture",
};

/** Prefs as kept (anything missing or of the wrong kind: the default). */
export function readPrefs(saved: Record<string, unknown> | undefined): RenderPrefs {
  const out = { ...RENDER_DEFAULTS } as Record<string, unknown>;
  for (const [k, v] of Object.entries(saved ?? {})) if (k in RENDER_DEFAULTS && typeof v === typeof (RENDER_DEFAULTS as unknown as Record<string, unknown>)[k]) out[k] = v;
  return out as unknown as RenderPrefs;
}

export const SIZES: { id: string; name: string; size: [number, number] | null }[] = [
  { id: "view", name: "As the view", size: null },
  { id: "hd", name: "HD 1280 × 720", size: [1280, 720] },
  { id: "fhd", name: "Full HD 1920 × 1080", size: [1920, 1080] },
  { id: "qhd", name: "2560 × 1440", size: [2560, 1440] },
  { id: "uhd", name: "4K 3840 × 2160", size: [3840, 2160] },
  { id: "sq", name: "Square 1600 × 1600", size: [1600, 1600] },
  { id: "portrait", name: "Upright 1080 × 1350", size: [1080, 1350] },
  { id: "story", name: "Phone 1080 × 1920", size: [1080, 1920] },
  { id: "a4", name: "A4 landscape 3508 × 2480", size: [3508, 2480] },
  { id: "custom", name: "Own size", size: null },
];

export const QUALITY: { id: string; name: string; samples: number }[] = [
  { id: "preview", name: "Quick look", samples: 6 },
  { id: "draft", name: "Draft", samples: 16 },
  { id: "good", name: "Good", samples: 48 },
  { id: "best", name: "Best", samples: 128 },
  { id: "max", name: "Highest", samples: 256 },
];

/** The picture's size in px (as the view: its size on the screen, twice over for sharpness). */
export function pictureSize(p: RenderPrefs, view: [number, number]): [number, number] {
  const fixed = SIZES.find((s) => s.id === p.size)?.size;
  if (fixed) return fixed;
  if (p.size === "custom") return [clampPx(p.width), clampPx(p.height)];
  return [clampPx(view[0] * 2), clampPx(view[1] * 2)];
}
const clampPx = (v: number) => Math.max(16, Math.min(8192, Math.round(Number.isFinite(v) ? v : 1024)));

export const samplesOf = (p: RenderPrefs) => QUALITY.find((q) => q.id === p.quality)?.samples ?? 48;

/** The lights of the prefs (a preset's numbers as changed by hand). */
export function lightingOf(p: RenderPrefs): Lighting {
  return {
    sunAzimuth: p.sunAzimuth,
    sunElevation: p.sunElevation,
    softness: p.softness,
    sunColor: p.sunColor,
    sunPower: p.sunPower,
    skyColor: LIGHTS.find((l) => l.id === p.light)?.light.skyColor ?? "#ffffff",
    skyPower: p.skyPower,
    roomPower: p.roomPower,
    exposure: p.exposure,
    withCamera: p.withCamera,
  };
}

/** A preset's lights put into the prefs. */
export function withLightPreset(p: RenderPrefs, id: string): RenderPrefs {
  const l = LIGHTS.find((x) => x.id === id);
  return l ? { ...p, light: id, ...l.light } : p;
}

// ------------------------------------------------------------------ shots

/** The standard views a shot can be: where the camera stands, round the model. */
export const STANDARD_VIEWS: { id: string; name: string; azimuth: number; elevation: number }[] = [
  { id: "iso", name: "Isometric", azimuth: -60, elevation: 30 },
  { id: "isoBack", name: "Isometric from behind", azimuth: 120, elevation: 30 },
  { id: "hero", name: "Low front corner", azimuth: -35, elevation: 12 },
  { id: "front", name: "Front", azimuth: -90, elevation: 0 },
  { id: "back", name: "Back", azimuth: 90, elevation: 0 },
  { id: "left", name: "Left", azimuth: 180, elevation: 0 },
  { id: "right", name: "Right", azimuth: 0, elevation: 0 },
  { id: "top", name: "Top", azimuth: -90, elevation: 90 },
  { id: "bottom", name: "Bottom", azimuth: -90, elevation: -90 },
];

const rad = (d: number) => (d * Math.PI) / 180;

/** A shot of a standard view of a model whose box's middle is `centre` and half-diagonal `radius`. */
export function standardShot(id: string, centre: Vec3, radius: number, id0: string): RenderShot | null {
  const s = STANDARD_VIEWS.find((x) => x.id === id);
  if (!s) return null;
  // (Straight up or down: a hair off, so "up" on the picture is decided.)
  const el = Math.max(-89.9, Math.min(89.9, s.elevation));
  return { id: id0, name: s.name, target: [...centre] as Vec3, distance: Math.max(radius, 1e-3) * 4, azimuth: rad(s.azimuth), elevation: rad(el), ortho: s.elevation === 0 || Math.abs(s.elevation) === 90, on: true, fit: true };
}

/** A shot of the view as it is (its framing kept). */
export function shotOfView(v: SavedView, id: string, name: string): RenderShot {
  return { ...v, id, name, on: true };
}

/** A name not taken yet: "Shot 3". */
export function newShotName(shots: readonly { name: string }[], base = "Shot"): string {
  const taken = new Set(shots.map((s) => s.name));
  if (!taken.has(base) && base !== "Shot") return base;
  for (let i = 1; ; i++) if (!taken.has(`${base} ${i}`)) return `${base} ${i}`;
}

export function shotsOf(doc: ProjectDoc): RenderShot[] {
  return doc.render?.shots ?? [];
}
export function looksOf(doc: ProjectDoc): Record<string, RenderLook> {
  return doc.render?.looks ?? {};
}

/** The project's render part with these shots / looks (empty: none at all). */
export function withRender(_doc: ProjectDoc, shots: RenderShot[], looks: Record<string, RenderLook>): ProjectDoc["render"] {
  return shots.length || Object.keys(looks).length ? { shots, looks } : undefined;
}

// ------------------------------------------------------------------ files

const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "_").replace(/\s+/g, " ").trim() || "render";

/** A picture's file name. */
export function fileName(p: Pick<RenderPrefs, "naming" | "format">, project: string, shot: string, n: number, when = new Date()): string {
  const ext = p.format === "jpeg" ? "jpg" : p.format;
  const date = `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, "0")}-${String(when.getDate()).padStart(2, "0")}`;
  const base = p.naming === "number" ? `${safe(project)} ${String(n).padStart(3, "0")}` : p.naming === "shotDate" ? `${safe(project)} - ${safe(shot)} - ${date}` : `${safe(project)} - ${safe(shot)}`;
  return `${base}.${ext}`;
}

/** Names made different where two would be the same ("a.png", "a (2).png"). */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const k = n.toLowerCase();
    const c = (seen.get(k) ?? 0) + 1;
    seen.set(k, c);
    if (c === 1) return n;
    const dot = n.lastIndexOf(".");
    return dot > 0 ? `${n.slice(0, dot)} (${c})${n.slice(dot)}` : `${n} (${c})`;
  });
}

export const mimeOf = (f: RenderPrefs["format"]) => (f === "jpeg" ? "image/jpeg" : f === "webp" ? "image/webp" : "image/png");

/** The turns of a turntable: `frames` pictures over `degrees`, a full turn not repeating its first. */
export function turnSteps(frames: number, degrees: number): number[] {
  const n = Math.max(2, Math.min(720, Math.round(frames)));
  const full = Math.abs(Math.abs(degrees) - 360) < 1e-6;
  const step = degrees / (full ? n : n - 1);
  return Array.from({ length: n }, (_, k) => k * step);
}
