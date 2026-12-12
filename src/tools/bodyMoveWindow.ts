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

  constructor(private host: BodyMoveHost) {
    document.body.append(this.box);
    if (keptAt) Object.assign(this.box.style, { left: `${keptAt.x}px`, top: `${keptAt.y}px`, right: "auto" });
    this.box.addEventListener("pointerdown", (e) => e.stopPropagation());
    this.draw();
  }

  dispose(): void {
    this.box.remove();
  }

  /** Drawn again from the host's values (not under a number being typed: only then its own box is left alone). */
  draw(): void {
    const typing = this.box.contains(document.activeElement) && (document.activeElement as HTMLElement | null)?.tagName === "INPUT";
    if (typing) return;
    const h = this.host;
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
    const num = (value: number, kind: "length" | "angle", set: (v: number) => void) => {
      const i = document.createElement("input");
      i.className = "sk-move-num";
      i.inputMode = "decimal";
      i.value = trimNum(kind === "length" ? toDisplay(value) : value, 4);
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
    const at = (q: Vec3 | null) => (q ? q.map((c) => trimNum(toDisplay(c))).join(", ") : "");
    row("Objects", el("span", "sk-move-val", `${h.bodies} ${h.bodies === 1 ? "body" : "bodies"}`));
    row(
      "Type",
      btn("Free move", h.mode === "free", () => h.setMode("free")),
      btn("Point to point", h.mode === "p2p", () => h.setMode("p2p")),
    );
    if (h.mode === "free") {
      row(
        "Pivot",
        btn(h.picking === "pivot" ? "Tap a point…" : h.pivotSet ? at(h.pivot) : "Set pivot", h.picking === "pivot", () => h.pick(h.picking === "pivot" ? null : "pivot")),
        btn("Centre", false, () => h.centre()),
      );
      if (h.pivotSet || h.picking === "pivot") (["X", "Y", "Z"] as const).forEach((l, i) => row(`Pivot ${l}`, num(h.pivot[i], "length", (v) => h.setPivot(i as 0 | 1 | 2, v))));
    } else {
      row("From", btn(h.picking === "from" ? "Tap a point…" : at(h.from) || "Tap a point", h.picking === "from", () => h.pick("from")));
      row("To", btn(h.picking === "to" ? "Tap a point…" : at(h.to) || "Tap a point", h.picking === "to", () => h.pick(h.from ? "to" : "from")));
    }
    (["X", "Y", "Z"] as const).forEach((l, i) => row(`${l} distance`, num(h.delta[i], "length", (v) => h.setDelta(i as 0 | 1 | 2, v))));
    row(
      "Turn about",
      ...(["x", "y", "z"] as const).map((a) => btn(a.toUpperCase(), h.axis === a, () => h.setAxis(a))),
    );
    row("Angle", num(h.angle, "angle", (v) => h.setAngle(v)));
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
