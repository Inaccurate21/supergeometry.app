// Sketch › Modify › Check Sketch: a window over the sketch saying what it still lets change - free ways (sizes or
// constraints it still wants), the curves not held completely, the ends joined to nothing - with buttons that pick
// those curves and close the small gaps. While it is open the ends joined to nothing are marked red in the sketch.

import type { PointRef, Vec2 } from "../doc/types";
import { tr } from "../i18n";
import { el } from "./ui";

export interface SketchCheckHost {
  report(): { free: number | null; defined: boolean; loose: string[]; open: { ref: PointRef; at: Vec2 }[]; openCurves: string[] };
  /** Pick these curves in the sketch. */
  pick(ids: string[]): void;
  /** Close Gaps (its own window). */
  closeGaps(): Promise<void> | void;
  /** The window closed (the open ends stop being marked). */
  onClose?(): void;
  /** Draw the sketch again (the open ends marked anew). */
  refresh?(): void;
}

let win: HTMLElement | null = null;
let closed: (() => void) | undefined;

export function closeSketchCheck(): void {
  win?.remove();
  win = null;
  const f = closed;
  closed = undefined;
  f?.();
}

export function showSketchCheck(host: SketchCheckHost): void {
  closeSketchCheck();
  const w = el("div", "sel-filter inspect-win sketch-check");
  win = w;
  closed = host.onClose;
  const head = el("div", "sel-filter-head");
  head.append(el("span", "", tr("Check Sketch")));
  const x = el("button", "sel-filter-btn", "×");
  x.title = tr("Close");
  x.addEventListener("click", closeSketchCheck);
  head.append(x);
  const body = el("div", "sketch-check-body");
  w.append(head, body);
  document.body.append(w);
  const row = (label: string, value: string, cls = "") => {
    const r = el("div", `inspect-row ${cls}`);
    r.append(el("span", "inspect-label", label), el("span", "inspect-value", value));
    return r;
  };
  const draw = () => {
    if (win !== w) return;
    const r = host.report();
    host.refresh?.();
    body.replaceChildren();
    w.dataset.free = String(r.free);
    w.dataset.loose = String(r.loose.length);
    w.dataset.open = String(r.open.length);
    if (r.defined) body.append(el("div", "inspect-ok", tr("Fully defined: every curve is held by sizes and constraints.")));
    else body.append(row(tr("Free ways to change"), r.free === null ? tr("too big to work out") : String(r.free)));
    body.append(row(tr("Curves not held completely"), String(r.loose.length)));
    body.append(row(tr("Ends joined to nothing"), String(r.open.length)));
    const btns = el("div", "panel-buttons sketch-check-btns");
    if (r.loose.length) {
      const b = el("button", "text-btn sketch-check-loose", tr("Pick the loose curves"));
      b.addEventListener("click", () => host.pick(r.loose));
      btns.append(b);
    }
    if (r.open.length) {
      const b = el("button", "text-btn sketch-check-open", tr("Pick curves with open ends"));
      b.addEventListener("click", () => host.pick(r.openCurves));
      const g = el("button", "text-btn sketch-check-gaps", tr("Close Gaps"));
      g.addEventListener("click", async () => {
        await host.closeGaps();
        draw();
      });
      btns.append(b, g);
    }
    const again = el("button", "text-btn sketch-check-again", tr("Check again"));
    again.addEventListener("click", draw);
    btns.append(again);
    body.append(btns);
    body.append(el("div", "var-empty", r.open.length ? tr("An outline with open ends makes no profile to extrude: join its ends (Coincident) or close the gaps.") : tr("Curves not held completely can still be dragged: add sizes (Dimension) or constraints to hold them, or fix them.")));
  };
  draw();
}
