// The app's look (Settings → Theme): dark (as it was made), light (white), or
// black (AMOLED: true black, the screen's pixels off). Kept on this device;
// the app reloads in it. Light turns the panels and buttons over with a
// filter (src/style.css) and gives the 3D view its own light colours here.

export type Theme = "dark" | "light" | "amoled";
export const THEMES: [Theme, string][] = [
  ["dark", "Dark"],
  ["light", "Light"],
  ["amoled", "Black (AMOLED)"],
];

const KEY = "supergeometry.theme";

function read(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "dark" || v === "light" || v === "amoled") return v;
  } catch {
    // none kept
  }
  return "dark";
}

export const theme: Theme = read();

export function saveTheme(t: Theme): void {
  try {
    localStorage.setItem(KEY, t);
  } catch {
    // not kept
  }
}

/** The 3D view's colours in this theme. */
export const SCENE = {
  background: theme === "light" ? 0xeef0f3 : theme === "amoled" ? 0x000000 : 0x2b2d31,
  /** The grid's lines (0..1 grey). */
  grid: theme === "light" ? 0.32 : 0.78,
  sketch: theme === "light" ? 0x2a2d33 : 0xe8e8e8,
  sketchStrong: theme === "light" ? 0x000000 : 0xffffff,
};

if (typeof document !== "undefined" && document.documentElement?.dataset) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "light" ? "#f4f5f7" : theme === "amoled" ? "#000000" : "#1f2125");
}

/**
 * The accent: the colour of what is on, picked and pressed (Settings → Theme). Blue as the app came; set at once,
 * with no reload, and kept on this device.
 */
export const ACCENTS: [string, string][] = [
  ["#3d8bff", "Blue"],
  ["#14b3c0", "Teal"],
  ["#27b46e", "Green"],
  ["#f0841a", "Orange"],
  ["#e9535a", "Red"],
  ["#9068f5", "Violet"],
  ["#e7b928", "Amber"],
];
const ACCENT_KEY = "supergeometry.accent";

export function accent(): string {
  try {
    const v = localStorage.getItem(ACCENT_KEY);
    if (v && /^#[0-9a-f]{6}$/i.test(v)) return v;
  } catch {
    // none kept
  }
  return ACCENTS[0][0];
}

export function setAccent(c: string): void {
  try {
    localStorage.setItem(ACCENT_KEY, c);
  } catch {
    // not kept
  }
  applyAccent(c);
}

function applyAccent(c: string): void {
  const s = document.documentElement.style;
  if (c.toLowerCase() === ACCENTS[0][0]) {
    s.removeProperty("--accent");
    s.removeProperty("--accent-soft");
  } else {
    s.setProperty("--accent", c);
    s.setProperty("--accent-soft", `color-mix(in srgb, ${c} 18%, transparent)`);
  }
  window.dispatchEvent(new CustomEvent("sg-accent", { detail: c }));
}

if (typeof document !== "undefined" && typeof document.documentElement?.style?.removeProperty === "function") applyAccent(accent());
