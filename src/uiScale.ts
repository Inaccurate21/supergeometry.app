// Interface size (Settings → Interface size): on phones, tablets and in the
// Android app the whole page is drawn bigger or smaller - the page's viewport
// is scaled, so buttons, text and the model's handles all grow together and
// taps still land where they are drawn. A computer's browser has its own zoom
// for this (Ctrl + / Ctrl −), which the app already follows.

const KEY = "supergeometry.uiScale";
export const UI_SCALE_MIN = 0.6;
export const UI_SCALE_MAX = 1.8;

function read(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    if (v >= UI_SCALE_MIN && v <= UI_SCALE_MAX) return v;
  } catch {
    // none kept
  }
  return 1;
}

let scale = read();

export function uiScale(): number {
  return scale;
}

/** A browser that follows the page's viewport (phones, tablets, the Android app): a computer's ignores it. */
export function uiScaleWorks(): boolean {
  return matchMedia("(pointer: coarse)").matches || "SGAndroid" in window || navigator.maxTouchPoints > 0;
}

function apply(): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta) return;
  const s = Math.round(scale * 100) / 100;
  meta.content =
    s === 1
      ? "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover"
      : // (No width=: with it the page stayed as wide as the screen and was only drawn bigger, its right edge - More,
        // the view cube, the right column - cut off; without it the page is the screen's width over the size, 1164 px
        // of a 1280 px tablet at 110%, and all of it is on the screen.)
        `initial-scale=${s}, minimum-scale=${s}, maximum-scale=${s}, user-scalable=no, viewport-fit=cover`;
}

export function setUiScale(s: number): void {
  scale = Math.min(UI_SCALE_MAX, Math.max(UI_SCALE_MIN, Math.round(s * 100) / 100));
  try {
    localStorage.setItem(KEY, String(scale));
  } catch {
    // not kept
  }
  apply();
  // (Laid out again at the new size.)
  setTimeout(() => window.dispatchEvent(new Event("resize")), 50);
}

/** Whether the top bar's last button (More) is on the screen at the size now: a bigger size must leave it reachable. */
export function topBarFits(): boolean {
  const more = document.getElementById("more-btn");
  if (!more || !more.offsetParent) return true;
  const r = more.getBoundingClientRect();
  return r.width === 0 || r.right <= window.innerWidth + 1;
}

if (typeof document !== "undefined") {
  apply();
  // Kept bigger than this screen takes (a size set on another device, or before this check): back to 100% once the
  // page is laid out, so More - and with it Settings - can be reached.
  if (scale > 1 && typeof window !== "undefined")
    window.addEventListener("load", () => setTimeout(() => !topBarFits() && setUiScale(1), 800), { once: true });
}
