/**
 * The timeline: the project's steps in a row along the bottom of the view, oldest on the left - an option
 * (Settings › Screen › Timeline at the bottom). A step is a small icon: a click opens it, as in History; one that
 * failed is red, one switched off is faded. The marker after the last step on is the breakpoint: dragged back, the
 * steps after it are off (History's breakpoint); dragged to the end, every step is on again.
 */
import type { Feature } from "../doc/types";
import type { FeatureError } from "../kernel/protocol";
import { icons, type IconName } from "./icons";
import type { HistoryHandlers } from "./ui";
import { settings } from "../settings";

/** A step's icon, by its kind (one not listed: the History icon). */
const ICON: Partial<Record<string, IconName>> = {
  sketch: "sketch",
  extrude: "extrude",
  revolve: "revolve",
  sweep: "sweep",
  loft: "loft",
  fillet: "fillet",
  chamfer: "chamfer",
  shell: "shell",
  hole: "hole",
  thread: "thread",
  mirror: "mirror",
  pattern: "patternLinear",
  boolean: "union",
  combine: "union",
  import: "file",
  plane: "plane",
  axis: "axis",
  cpoint: "point",
  transform: "move",
  split: "split",
  thicken: "thicken",
  draft: "draft",
  rib: "rib",
  freeform: "freeform",
  image: "image",
  delete: "trash",
};

let bar: HTMLElement | null = null;

/** Drawn again with History (and when the setting changes): the steps as History has them. */
export function renderTimeline(features: readonly Feature[], errors: FeatureError[], activeId: string | null, h: HistoryHandlers): void {
  if (!settings.value.timeline) {
    bar?.remove();
    bar = null;
    document.body.classList.remove("has-timeline");
    return;
  }
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "timeline-bar";
    document.body.append(bar);
  }
  document.body.classList.add("has-timeline");
  const row = document.createElement("div");
  row.className = "tl-row";
  const firstBack = features.findIndex((f) => f.rolledBack);
  const on = firstBack < 0 ? features.length : firstBack;
  const marker = document.createElement("div");
  marker.className = "tl-marker";
  marker.title = "Breakpoint - drag it back to see the project at an earlier step";
  features.forEach((f, i) => {
    if (i === on) row.append(marker);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tl-step";
    b.dataset.step = f.id;
    if (errors.some((e) => e.featureId === f.id)) b.classList.add("error");
    if (f.suppressed) b.classList.add("off");
    if (f.rolledBack) b.classList.add("later");
    if (f.id === activeId) b.classList.add("active");
    b.innerHTML = icons[ICON[f.type] ?? "history"];
    b.title = f.name;
    b.addEventListener("click", () => h.edit(f.id));
    b.addEventListener("pointerenter", () => h.hover?.(f.id));
    b.addEventListener("pointerleave", () => h.hover?.(null));
    row.append(b);
  });
  if (on >= features.length) row.append(marker);
  // The marker dragged: dropped in the gap nearest the pointer - after that step the rest are off.
  marker.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    marker.classList.add("dragging");
    const steps = [...row.querySelectorAll<HTMLElement>(".tl-step")];
    let after = on - 1;
    // (Followed on the whole page, not by capture on the marker: the marker moves along the row as it is dragged,
    // and an element moved in the page lets its capture go.)
    const move = (ev: PointerEvent) => {
      // (After the last step whose middle is left of the pointer: -1, before them all.)
      after = -1;
      steps.forEach((s, i) => {
        const r = s.getBoundingClientRect();
        if (ev.clientX > r.left + r.width / 2) after = i;
      });
      const at = steps[after + 1];
      if (at) row.insertBefore(marker, at);
      else row.append(marker);
    };
    const up = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
      marker.classList.remove("dragging");
      // (Before every step: the first one stays on - a project with nothing built is not a stage to look at.)
      const keep = Math.max(after, 0);
      if (keep >= features.length - 1) {
        if (on < features.length) h.breakAfter?.(null);
      } else if (keep !== on - 1) h.breakAfter?.(features[keep].id);
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
  });
  bar.replaceChildren(row);
  // (The step being edited, or the last one, in sight.)
  const focus = row.querySelector<HTMLElement>(".tl-step.active") ?? marker;
  focus.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}
