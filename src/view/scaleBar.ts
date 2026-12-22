// Scale bar: a ruler in the corner of the view, a round length long (1, 2 or 5 times a power of ten in the unit the
// project is in), so how big a thing on the screen is can be read off at a glance - as on a map. Measured at the
// view's centre (in a perspective view things nearer look bigger: there it says so).

import { UNIT_LABEL, UNIT_MM, trim, units } from "../units";
import { settings } from "../settings";
import { tr } from "../i18n";

/** The round length (in the current unit) whose bar comes nearest to `want` pixels without going over twice that. */
export function roundBar(mmPerPx: number, want = 110): { value: number; mm: number; px: number } {
  const unitMm = UNIT_MM[units()];
  const raw = (mmPerPx * want) / unitMm;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const steps = [1, 2, 5, 10].map((k) => k * p);
  const value = steps.reduce((a, b) => (Math.abs(Math.log(b / raw)) < Math.abs(Math.log(a / raw)) ? b : a));
  const mm = value * unitMm;
  return { value, mm, px: mm / mmPerPx };
}

interface Host {
  canvas: HTMLCanvasElement;
  frameHooks: Set<() => void>;
  mmPerPx: () => number;
  ortho: () => boolean;
}

export function installScaleBar(host: Host): void {
  const el = document.createElement("div");
  el.className = "scale-bar";
  el.dataset.test = "scale-bar";
  const bar = document.createElement("div");
  bar.className = "scale-bar-line";
  const label = document.createElement("span");
  el.append(bar, label);
  (host.canvas.parentElement ?? document.body).append(el);
  let last = "";
  host.frameHooks.add(() => {
    const on = settings.value.showScaleBar;
    el.hidden = !on;
    if (!on) return;
    const r = roundBar(host.mmPerPx());
    const text = `${trim(r.value, 6)} ${UNIT_LABEL[units()]}${host.ortho() ? "" : ` ${tr("(at the centre)")}`}`;
    const key = `${Math.round(r.px * 10)}|${text}`;
    if (key === last) return;
    last = key;
    bar.style.width = `${r.px.toFixed(1)}px`;
    label.textContent = text;
    el.dataset.mm = String(r.mm);
    el.dataset.px = r.px.toFixed(2);
  });
}
