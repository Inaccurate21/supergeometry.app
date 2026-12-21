// Orbit centre: a button under the view cube. Tap it, then tap a body, a sketch
// or the ground: from then on the view turns about that point. Zoom to fit
// (or tapping empty space while choosing) goes back to turning about the view's centre.

import { BufferGeometry, Points, Vector3 } from "three";
import type { Viewport } from "../view/viewport";
import { dotMaterial } from "../view/viewport";
import { GROUND } from "../geom";
import { icons } from "./icons";

const PIVOT_TITLE = "Orbit centre: tap here, then tap where the view should turn around (tap here again for the origin)";

export class PivotButton {
  readonly el = document.createElement("button");
  private cursor = document.createElement("div");
  private choosing = false;
  /** While choosing: the point the pointer would snap to (none over a bare face or the ground). */
  private hover: Vector3 | null = null;
  private hoverAsked = false;
  /** The dot is shown until then (a second after the centre is placed). */
  private shownUntil = 0;
  private hideTimer = 0;
  private marker: Points;
  private origin: Points;

  constructor(private view: Viewport, private toast: (text: string) => void) {
    this.el.className = "vc-roll bottom left pivot-btn";
    this.el.title = PIVOT_TITLE;
    this.el.innerHTML = icons.pivot;
    // A tap starts choosing; a second tap, with no point chosen in between, puts the centre back on the origin.
    this.el.addEventListener("click", () => (this.choosing ? this.place(new Vector3()) : this.setChoosing(true)));
    this.cursor.className = "pivot-cursor";
    this.cursor.innerHTML = icons.pivot;
    this.cursor.hidden = true;
    document.body.append(this.cursor);
    this.marker = new Points(new BufferGeometry().setFromPoints([new Vector3()]), dotMaterial({ color: 0x3d8bff, size: 10 }));
    this.marker.renderOrder = 60;
    (this.marker.material as { depthTest: boolean }).depthTest = false;
    this.marker.visible = false;
    view.overlay.add(this.marker);
    // The origin, while choosing: a red dot drawn over the model, so it is found (and snapped to) behind it.
    this.origin = new Points(new BufferGeometry().setFromPoints([new Vector3()]), dotMaterial({ color: 0xff3b30, size: 14 }));
    this.origin.renderOrder = 59;
    (this.origin.material as { depthTest: boolean }).depthTest = false;
    this.origin.visible = false;
    view.overlay.add(this.origin);
    // While choosing, the next press on the model picks the point (and goes nowhere else).
    view.canvas.addEventListener(
      "pointerdown",
      (e) => {
        if (!this.choosing || e.button !== 0) return;
        e.stopImmediatePropagation();
        e.preventDefault();
        const r = view.canvas.getBoundingClientRect();
        this.pick(e.clientX - r.left, e.clientY - r.top);
      },
      true,
    );
    window.addEventListener("pointermove", (e) => {
      if (!this.choosing) return;
      this.cursor.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
      // (Once a frame at most: the snap point under the pointer.)
      if (this.hoverAsked || e.target !== view.canvas) return;
      this.hoverAsked = true;
      const r = view.canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      requestAnimationFrame(() => {
        this.hoverAsked = false;
        if (!this.choosing) return;
        const at = this.at(x, y);
        const next = at?.snapped ? at.point : null;
        if (next === this.hover || (next && this.hover && next.equals(this.hover))) return;
        this.hover = next;
        view.requestRender();
      });
    });
    // Escape while choosing: stops choosing, and that is all it does (it let go of the pick or closed the tool too).
    window.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !this.choosing) return;
      e.stopImmediatePropagation();
      this.setChoosing(false);
    });
    view.frameHooks.add(() => this.layout());
  }

  private setChoosing(on: boolean): void {
    this.choosing = on;
    this.el.classList.toggle("on", on || !!this.view.cam.pivot);
    this.cursor.hidden = !on;
    // (While choosing the button is the way back to the origin, and looks it.)
    this.el.innerHTML = on ? icons.reset : icons.pivot;
    this.el.title = on ? "Tap again to put the orbit centre back on the origin" : PIVOT_TITLE;
    if (!on) this.hover = null;
    this.view.requestRender();
    this.view.canvas.style.cursor = on ? "crosshair" : "";
    if (on) this.toast("Tap a point on the model to turn the view around it");
  }

  /**
   * Where a tap at x, y puts the centre: on a corner of a body or the origin when one is within reach (it snaps to
   * them), else on the edge, sketch line or face under it, else on the ground. `snapped`: it is on a corner, the
   * origin, an edge or a sketch line.
   */
  private at(x: number, y: number): { point: Vector3; snapped: boolean } | null {
    const hit = this.view.pick(x, y, { edgeTolPx: 12, curves: true, vertices: true, origin: true, planes: false, axes: false });
    const at = hit?.point ?? this.view.rayToPlane(x, y, GROUND);
    if (!at) return null;
    return { point: new Vector3(...(at as [number, number, number])), snapped: !!hit?.point && ["vertex", "origin", "edge", "curve", "point"].includes(hit.kind) };
  }

  private pick(x: number, y: number): void {
    const at = this.at(x, y);
    this.place(at ? at.point : null);
  }

  /** The centre is there from now on (null: the view's own), and choosing is over. */
  private place(at: Vector3 | null): void {
    this.view.cam.pivot = at;
    this.hover = null;
    // The dot shows where the centre went, for a second.
    this.shownUntil = performance.now() + 1000;
    clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => this.view.requestRender(), 1020);
    this.setChoosing(false);
    this.view.requestRender();
  }

  private layout(): void {
    const pivot = this.view.cam.pivot;
    // The dot: while choosing, on the corner, edge or line the pointer would snap to; after the tap, on the new
    // centre for a second. (The button stays lit for as long as there is a centre.)
    const p = this.choosing ? this.hover : pivot && performance.now() < this.shownUntil ? pivot : null;
    this.marker.visible = !!p;
    this.origin.visible = this.choosing;
    this.el.classList.toggle("on", this.choosing || !!pivot);
    if (p) {
      this.marker.position.copy(p);
      this.marker.updateMatrixWorld();
    }
  }
}
