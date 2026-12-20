// Fly: moving through the model freely, as a spectator does in a game. W A S D move, Q and E go down and up, the
// right mouse button held looks about, Shift goes faster, the wheel sets the speed, Escape leaves. While it is on the
// keys are its own: the app's one-key shortcuts wait until it is off. A click still picks, as ever.

import { Vector3 } from "three";
import { isCoarse } from "../device";
import { settings } from "../settings";
import type { Viewport } from "./viewport";

/** The keys that move, by where they are on the keyboard (so they are the same four on every layout). */
const MOVES: Record<string, [number, number, number]> = {
  KeyW: [1, 0, 0],
  ArrowUp: [1, 0, 0],
  KeyS: [-1, 0, 0],
  ArrowDown: [-1, 0, 0],
  KeyD: [0, 1, 0],
  ArrowRight: [0, 1, 0],
  KeyA: [0, -1, 0],
  ArrowLeft: [0, -1, 0],
  KeyE: [0, 0, 1],
  KeyQ: [0, 0, -1],
};

export class Fly {
  on = false;
  /** Called when it goes on or off (a list showing it). */
  changed: (() => void) | null = null;
  private held = new Set<string>();
  private fast = false;
  /** The speed set with the wheel, as a multiple of the usual. */
  private pace = 1;
  private last = 0;
  /** The model's size (mm), measured as the mode goes on and now and then after: the speed follows it. */
  private size = 200;
  private sizedAt = 0;
  private chip: HTMLButtonElement | null = null;
  /** The view was flat when Fly went on (it was put in perspective), and whether the setting was changed by hand since. */
  private wasOrtho = false;
  private orthoTouched = false;

  constructor(private view: Viewport) {
    window.addEventListener("keydown", (e) => this.key(e, true), true);
    window.addEventListener("keyup", (e) => this.key(e, false), true);
    window.addEventListener("blur", () => this.held.clear());
    window.addEventListener("wheel", (e) => this.wheel(e), { capture: true, passive: false });
    view.frameHooks.add(() => this.step());
    let ortho = settings.value.ortho;
    settings.onChange((s) => {
      if (s.ortho === ortho) return;
      ortho = s.ortho;
      if (this.on && !this.setting) this.orthoTouched = true;
    });
  }

  toggle(): void {
    this.set(!this.on);
  }

  set(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    this.held.clear();
    this.fast = false;
    this.last = 0;
    this.view.cam.fly(on);
    // Flying starts in perspective: flat, moving forward shows nothing. The setting itself is switched, so Settings
    // shows what the view is, and Orthographic switched on there while flying is taken as asked. Left untouched, the
    // setting goes back to what it was as Fly goes off.
    if (on) {
      this.wasOrtho = settings.value.ortho;
      if (this.wasOrtho) this.own(false);
    } else if (this.wasOrtho && !this.orthoTouched) this.own(true);
    this.wasOrtho = this.wasOrtho && on;
    this.orthoTouched = false;
    document.body.classList.toggle("flying", on);
    if (on) {
      this.measure();
      this.chip = document.createElement("button");
      this.chip.id = "fly-chip";
      this.chip.type = "button";
      this.chip.title = "Leave Fly (Esc)";
      this.chip.addEventListener("click", () => this.set(false));
      document.body.append(this.chip);
      this.label();
    } else {
      this.chip?.remove();
      this.chip = null;
    }
    this.view.requestRender();
    this.changed?.();
  }

  /** The setting switched by Fly itself (not by hand). */
  private setting = false;
  private own(ortho: boolean): void {
    this.setting = true;
    try {
      settings.set("ortho", ortho);
    } finally {
      this.setting = false;
    }
  }

  private label(): void {
    if (!this.chip) return;
    const pace = Math.abs(this.pace - 1) < 0.05 ? "" : `  ·  speed × ${this.pace < 1 ? this.pace.toFixed(2) : this.pace.toFixed(1)}`;
    this.chip.textContent = `Fly  ·  W A S D move  ·  Q E down, up  ·  hold right button to look  ·  Shift faster  ·  wheel sets speed${pace}  ·  Esc leaves`;
  }

  private measure(): void {
    const box = this.view.bounds();
    const d = box.isEmpty() ? 0 : box.getSize(new Vector3()).length();
    this.size = Number.isFinite(d) && d > 0 ? d : 200;
    this.sizedAt = performance.now();
  }

  /** Whether a key is typed into something (a size box, a name): it is that thing's, flying or not. */
  private typing(e: Event): boolean {
    const t = e.target as HTMLElement | null;
    return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || !!t.isContentEditable || !!document.querySelector(".dialog-back"));
  }

  private key(e: KeyboardEvent, down: boolean): void {
    if (!this.on) return;
    if (!down) {
      this.held.delete(e.code);
      this.fast = e.shiftKey;
      return;
    }
    if (this.typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    this.fast = e.shiftKey;
    if (e.key === "Escape") {
      this.set(false);
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (MOVES[e.code]) {
      if (!this.held.size) this.last = 0;
      this.held.add(e.code);
      this.view.requestRender();
    } else if (e.key.length !== 1) return; // (Tab, F5 and the like stay the browser's and the page's.)
    // A letter, a digit, a sign: the app's own key for it waits while Fly is on.
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  private wheel(e: WheelEvent): void {
    if (!this.on || e.ctrlKey || e.target !== this.view.canvas) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const px = e.deltaY * (e.deltaMode === 1 ? 100 / 3 : e.deltaMode === 2 ? 800 : 1);
    this.pace = Math.min(20, Math.max(0.05, this.pace * Math.exp(-px * 0.0015)));
    this.label();
  }

  /** Each frame while a key is held: on by the time since the last frame, so the speed is the same on any screen. */
  private step(): void {
    if (!this.on || !this.held.size) return;
    const now = performance.now();
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    if (now - this.sizedAt > 3000) this.measure();
    let f = 0, r = 0, u = 0;
    for (const k of this.held) {
      const m = MOVES[k];
      if (m) (f += m[0]), (r += m[1]), (u += m[2]);
    }
    if (f || r || u) {
      const cam = this.view.cam;
      const m = cam.camera.matrixWorld;
      // Forward is where the eye looks, sideways is the screen's right, up and down are the world's.
      const v = new Vector3()
        .addScaledVector(cam.viewDir(), f)
        .addScaledVector(new Vector3().setFromMatrixColumn(m, 0), r)
        .addScaledVector(new Vector3(0, 0, 1), u);
      if (v.lengthSq() > 1e-12) cam.move(v.normalize().multiplyScalar(this.size * 0.35 * this.pace * (this.fast ? 4 : 1) * dt));
    }
    this.view.requestRender();
  }
}

// Whether this device has keys to fly with: a computer has; a phone or tablet has once a key was pressed on a
// keyboard joined to it.
let keysSeen = !isCoarse;
if (typeof window !== "undefined") window.addEventListener("keydown", (e) => e.isTrusted && e.key.length === 1 && (keysSeen = true), true);
export const canFly = (): boolean => keysSeen;

const flies = new WeakMap<Viewport, Fly>();
/** The view's Fly mode (one per view, made when first asked for). */
export function flyOf(view: Viewport): Fly {
  let f = flies.get(view);
  if (!f) flies.set(view, (f = new Fly(view)));
  return f;
}
