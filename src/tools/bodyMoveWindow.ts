// Move / Copy for bodies, in a window of its own (as in a sketch): free move with a pivot that can be set anywhere,
// or point to point; the distances along X, Y and Z, a turn about X, Y or Z, Create copy, OK and Cancel. Dragged by
// its title; kept where it was put for the next move.

import type { Vec3 } from "../doc/types";
import { el } from "../ui/ui";
import { evaluate, toDisplay, trim as trimNum } from "../units";

export type MoveAxis = "x" | "y" | "z";

/** What the window shows and what it changes: the Move step being made. */
export interface BodyMoveHost {
  bodies: number;
  mode: "free" | "p2p";
  /** What the next tap in the view sets (null: nothing - taps work as usual). */
  picking: "pivot" | "from" | "to" | null;
  pivot: Vec3;
  /** The pivot was set (not the bodies' middle). */
  pivotSet: boolean;
  from: Vec3 | null;
  to: Vec3 | null;
  delta: Vec3;
  axis: MoveAxis;
  angle: number;
  copy: boolean;
  setMode(m: "free" | "p2p"): void;
  pick(what: "pivot" | "from" | "to" | null): void;
  centre(): void;
  setPivot(i: 0 | 1 | 2, v: number): void;
  setDelta(i: 0 | 1 | 2, v: number): void;
  setAxis(a: MoveAxis): void;
  setAngle(v: number): void;
  setCopy(on: boolean): void;
  ok(): void;
  cancel(): void;
  toast(text: string): void;
}

let keptAt: { x: number; y: number } | null = null;

export class BodyMoveWindow {
  private box = el("div", "sk-move-dlg body-move-dlg");
  /** What the window holds (its rows and which buttons are on): built again only when this changes. */
  private shape = "";
  /** A button of the window held down, until its click has been given (see draw). */
  private held = false;
  private stale = false;
  private readonly release = () =>
    window.setTimeout(() => {
      this.held = false;
      if (this.stale && this.box.isConnected) this.draw();
    }, 0);

  constructor(private host: BodyMoveHost) {
    document.body.append(this.box);
    if (keptAt) Object.assign(this.box.style, { left: `${keptAt.x}px`, top: `${keptAt.y}px`, right: "auto" });
    this.box.addEventListener("pointerdown", (e) => e.stopPropagation());
    this.box.addEventListener("pointerdown", (e) => void (this.held = e.button === 0), true);
    window.addEventListener("pointerup", this.release, true);
    window.addEventListener("pointercancel", this.release, true);
    this.draw();
  }

  dispose(): void {
    window.removeEventListener("pointerup", this.release, true);
    window.removeEventListener("pointercancel", this.release, true);
    this.box.remove();
  }

  /** A length or an angle as its box shows it. */
  private text(value: number, kind: "length" | "angle"): string {
    return trimNum(kind === "length" ? toDisplay(value) : value, 4);
  }
  private place(q: Vec3 | null): string {
    return q ? q.map((c) => trimNum(toDisplay(c))).join(", ") : "";
  }

  /**
   * The numbers as they are now, put into the boxes that are there - while a handle is dragged this is all that
   * happens, many times a second. The box being typed in is left alone; every other one follows.
   */
  private values(): void {
    const h = this.host;
    const now: Record<string, number> = { px: h.pivot[0], py: h.pivot[1], pz: h.pivot[2], dx: h.delta[0], dy: h.delta[1], dz: h.delta[2], ang: h.angle };
    this.box.querySelectorAll<HTMLInputElement>("input[data-k]").forEach((i) => {
      if (document.activeElement === i) return;
      const v = this.text(now[i.dataset.k!], i.dataset.k === "ang" ? "angle" : "length");
      if (i.value !== v) i.value = v;
    });
    const pivot = this.box.querySelector<HTMLElement>("[data-k=pivot]");
    if (pivot && h.picking !== "pivot" && h.pivotSet && pivot.textContent !== this.place(h.pivot)) pivot.textContent = this.place(h.pivot);
  }

  /**
   * Drawn from the host's values. Its rows and buttons are built again only when what it holds changes (the kind of
   * move, what is being picked, the axis...): a handle dragged changes only numbers, and those are put into the boxes
   * as they are (see values). Never built again under a number being typed, nor under a button being pressed - a
   * button built again between the press and the release is another button, and its click was lost (a value typed
   * is taken the moment another button is pressed).
   */
  draw(): void {
    const h = this.host;
    const shape = JSON.stringify([h.bodies, h.mode, h.picking, h.pivotSet, h.axis, h.copy, this.place(h.from), this.place(h.to)]);
    const typing = this.box.contains(document.activeElement) && (document.activeElement as HTMLElement | null)?.tagName === "INPUT" && (document.activeElement as HTMLInputElement).type !== "checkbox";
    if (shape === this.shape || typing || this.held) {
      this.stale = shape !== this.shape;
      return this.values();
    }
    this.shape = shape;
    this.stale = false;
    const d = this.box;
    d.replaceChildren();
    const head = el("div", "sk-move-head");
    head.append(el("span", "", "Move / Copy"));
    const x = el("button", "sk-move-x", "×");
    x.title = "Cancel";
    x.addEventListener("click", () => h.cancel());
    head.append(x);
    head.addEventListener("pointerdown", (e) => {
      if (e.target === x) return;
      const r = d.getBoundingClientRect();
      const ox = e.clientX - r.left;
      const oy = e.clientY - r.top;
      const move = (ev: PointerEvent) => {
        keptAt = { x: Math.max(0, Math.min(window.innerWidth - 60, ev.clientX - ox)), y: Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - oy)) };
        Object.assign(d.style, { left: `${keptAt.x}px`, top: `${keptAt.y}px`, right: "auto" });
      };
      const up = () => (window.removeEventListener("pointermove", move), window.removeEventListener("pointerup", up));
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    });
    d.append(head);
    const row = (label: string, ...kids: HTMLElement[]) => {
      const r = el("div", "sk-move-row");
      r.append(el("span", "sk-move-label", label), ...kids);
      d.append(r);
      return r;
    };
    const btn = (label: string, on: boolean, run: () => void) => {
      const b = el("button", `sk-move-btn${on ? " on" : ""}`, label);
      b.addEventListener("click", run);
      return b;
    };
    const num = (key: string, value: number, kind: "length" | "angle", set: (v: number) => void) => {
      const i = document.createElement("input");
      i.className = "sk-move-num";
      i.inputMode = "decimal";
      i.dataset.k = key;
      i.value = this.text(value, kind);
      i.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter") i.blur();
      });
      i.addEventListener("change", () => {
        const v = evaluate(i.value, kind);
        if (v === null) return h.toast(`"${i.value}" isn't a valid value`);
        set(v);
      });
      return i;
    };
    const at = (q: Vec3 | null) => this.place(q);
    row("Objects", el("span", "sk-move-val", `${h.bodies} ${h.bodies === 1 ? "body" : "bodies"}`));
    row(
      "Type",
      btn("Free move", h.mode === "free", () => h.setMode("free")),
      btn("Point to point", h.mode === "p2p", () => h.setMode("p2p")),
    );
    if (h.mode === "free") {
      const pivot = btn(h.picking === "pivot" ? "Tap a point…" : h.pivotSet ? at(h.pivot) : "Set pivot", h.picking === "pivot", () => h.pick(h.picking === "pivot" ? null : "pivot"));
      pivot.dataset.k = "pivot";
      // (A place, not words to put into another language.)
      if (h.picking !== "pivot" && h.pivotSet) pivot.classList.add("no-tr");
      row("Pivot", pivot, btn("Centre", false, () => h.centre()));
      if (h.pivotSet || h.picking === "pivot") (["X", "Y", "Z"] as const).forEach((l, i) => row(`Pivot ${l}`, num(`p${"xyz"[i]}`, h.pivot[i], "length", (v) => h.setPivot(i as 0 | 1 | 2, v))));
    } else {
      row("From", btn(h.picking === "from" ? "Tap a point…" : at(h.from) || "Tap a point", h.picking === "from", () => h.pick("from")));
      row("To", btn(h.picking === "to" ? "Tap a point…" : at(h.to) || "Tap a point", h.picking === "to", () => h.pick(h.from ? "to" : "from")));
    }
    (["X", "Y", "Z"] as const).forEach((l, i) => row(`${l} distance`, num(`d${"xyz"[i]}`, h.delta[i], "length", (v) => h.setDelta(i as 0 | 1 | 2, v))));
    row(
      "Turn about",
      ...(["x", "y", "z"] as const).map((a) => btn(a.toUpperCase(), h.axis === a, () => h.setAxis(a))),
    );
    row("Angle", num("ang", h.angle, "angle", (v) => h.setAngle(v)));
    const copy = document.createElement("input");
    copy.type = "checkbox";
    copy.checked = h.copy;
    copy.addEventListener("change", () => h.setCopy(copy.checked));
    row("Create copy", copy);
    const foot = el("div", "sk-move-foot");
    const ok = el("button", "sk-move-ok", "OK");
    ok.addEventListener("click", () => h.ok());
    const cancel = el("button", "sk-move-cancel", "Cancel");
    cancel.addEventListener("click", () => h.cancel());
    foot.append(cancel, ok);
    d.append(foot);
  }
}
