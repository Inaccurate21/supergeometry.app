// Fly: moving through the model freely, as a spectator does in a game. W A S D move, Q and E go down and up, the
// right mouse button held looks about, Shift goes faster, the wheel sets the speed, Escape or its own shortcut leaves. While it is on the
// keys are its own: the app's one-key shortcuts wait until it is off. A click still picks, as ever.

import { Vector3 } from "three";
import { isCoarse, isHeadset } from "../device";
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
  /** Whether a press is the shortcut that switches Fly on and off (the app's, or one set by hand): it is let through. */
  ownKey: ((e: KeyboardEvent) => boolean) | null = null;
  /** Called when it goes on or off (a list showing it). */
  changed: (() => void) | null = null;
  private held = new Set<string>();
  private fast = false;
  /** The speed set with the wheel, as a multiple of the usual. */
  private pace = 1;
  private last = 0;
  /** The turn the mouse has asked for and the view has not made yet (px). */
  private owed = { x: 0, y: 0 };
  /** What the sticks ask for now: forward, right, up, and turning to the right and down (each -1 to 1). */
  private stick = { f: 0, r: 0, u: 0, turn: 0, pitch: 0 };
  /** A headset's thumbstick, as its browser gives it to a page: scrolling (when it last came, and which way). */
  private scroll = { f: 0, turn: 0, at: 0 };
  /** The speed, said at the top for a second when it is changed. */
  private paceEl: HTMLElement | null = null;
  private paceTimer = 0;
  private showPace(): void {
    const el = (this.paceEl ??= document.body.appendChild(Object.assign(document.createElement("div"), { id: "fly-speed" })));
    el.setAttribute("role", "status");
    el.textContent = `Speed ${Math.round(this.pace * 100)}%`;
    if (!el.classList.contains("show")) {
      // Under the Fly button at the view cube; where that is not shown, at the top of the model in its middle. Either
      // way over the model only: moved down past whatever else is there (a panel, a window, the buttons at the top).
      const c = this.view.canvas;
      const r = c.getBoundingClientRect();
      const btn = document.querySelector<HTMLElement>(".fly-btn")?.getBoundingClientRect();
      const w = 130, h = 34;
      // (Kept whole on the screen: the cube is near its right edge.)
      const x = Math.min(window.innerWidth - w / 2 - 6, btn?.width ? btn.left + btn.width / 2 : r.left + r.width / 2);
      let y = btn?.width ? btn.bottom + 6 : r.top + 8;
      const free = (yy: number) =>
        [x - w / 2, x, x + w / 2].every((px) => [yy, yy + h].every((py) => document.elementFromPoint(px, py) === c));
      let moved = false;
      for (let i = 0; i < 30 && !free(y); i++) (y += 12), (moved = true);
      if (moved) y += 8;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    }
    el.classList.add("show");
    clearTimeout(this.paceTimer);
    this.paceTimer = window.setTimeout(() => el.classList.remove("show"), 1000);
  }
  /** When a controller's arrow, held, next changes the speed (0: none is held). */
  private paced = 0;
  /** How fast the eye is going: forward, to the right, up (mm a second). */
  private vel = new Vector3();
  /** The model's size (mm), measured as the mode goes on and now and then after: the speed follows it. */
  private size = 200;
  private sizedAt = 0;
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
    this.owed = { x: 0, y: 0 };
    this.vel.set(0, 0, 0);
    this.view.cam.fly(on);
    // (A turn made while flying comes here, to be eased over the next frames.)
    this.view.cam.lookSink = on
      ? (dx, dy) => {
          this.owed.x += dx;
          this.owed.y += dy;
          this.view.requestRender();
        }
      : null;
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
      requestAnimationFrame(this.watch);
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
    if (this.ownKey?.(e)) return;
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
    // A headset's browser gives a page its thumbstick as scrolling: there the stick flies - pushed up it goes
    // forward, to a side it turns - for as long as it is held (it scrolls on and on meanwhile).
    if (isHeadset) {
      const side = e.deltaX * (e.deltaMode === 1 ? 100 / 3 : 1);
      // (How far it scrolls says little - a headset sends small steps, and few of them: any scrolling is the stick
      // pushed all the way, toward whichever way it scrolls most; the other way counts once it is half as much.)
      const big = Math.max(Math.abs(px), Math.abs(side));
      const full = (v: number) => (big > 0 && Math.abs(v) >= big * 0.5 ? Math.sign(v) : 0);
      this.scroll = { f: full(-px), turn: full(side), at: performance.now() };
      this.view.requestRender();
      return;
    }
    this.pace = Math.min(20, Math.max(0.05, this.pace * Math.exp(-px * 0.0015)));
    this.showPace();
  }

  /**
   * The sticks of a game controller, or of a headset's two controllers where its browser hands them to a page: the
   * left one moves, the right one looks about; a game controller's triggers go down and up. Whether any is pushed.
   */
  private sticks(): boolean {
    const st = this.stick;
    st.f = st.r = st.u = st.turn = st.pitch = 0;
    const dead = (v: number | undefined) => (!v || Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
    let n = 0;
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad || !pad.connected) continue;
      if (pad.mapping === "xr-standard" || (pad as Gamepad & { hand?: string }).hand) {
        // One hand's controller: its stick is the second pair of axes (the first is a touchpad it may not have).
        const x = dead(pad.axes[2] ?? pad.axes[0]);
        const y = dead(pad.axes[3] ?? pad.axes[1]);
        const hand = (pad as Gamepad & { hand?: string }).hand || (n ? "right" : "left");
        if (hand === "left") (st.r += x), (st.f -= y);
        else (st.turn += x), (st.pitch += y);
      } else {
        (st.r += dead(pad.axes[0])), (st.f -= dead(pad.axes[1]));
        (st.turn += dead(pad.axes[2])), (st.pitch += dead(pad.axes[3]));
        st.u += (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0);
        // Its up and down arrows set the speed, as the wheel does: a step at each press, and on while one is held.
        const way = (pad.buttons[12]?.pressed ? 1 : 0) - (pad.buttons[13]?.pressed ? 1 : 0);
        const now = performance.now();
        if (!way) this.paced = 0;
        else if (now >= this.paced) {
          this.pace = Math.min(20, Math.max(0.05, this.pace * (way > 0 ? 1.25 : 0.8)));
          this.showPace();
          this.paced = now + (this.paced ? 130 : 350);
        }
      }
      n++;
    }
    if (performance.now() - this.scroll.at < 300) (st.f += this.scroll.f), (st.turn += this.scroll.turn);
    return !!(st.f || st.r || st.u || st.turn || st.pitch);
  }

  /** While Fly is on: the sticks are looked at each frame (they send no event), and a frame is drawn when one is pushed. */
  private watch = (): void => {
    if (!this.on) return;
    if (this.sticks()) this.view.requestRender();
    requestAnimationFrame(this.watch);
  };

  /**
   * Each frame while the eye is moving or turning. Both are eased: the look follows the mouse over a few frames
   * (a mouse reports in steps, and each step taken at once made the view jump), and the eye gathers speed and
   * comes to rest instead of starting and stopping dead. By the time since the last frame, so it feels the same
   * at any frame rate.
   */
  private step(): void {
    if (!this.on) return;
    const pushed = this.sticks();
    const turning = Math.abs(this.owed.x) + Math.abs(this.owed.y) > 0;
    const moving = this.vel.lengthSq() > 0;
    if (!this.held.size && !turning && !moving && !pushed) {
      this.last = 0;
      return;
    }
    const now = performance.now();
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    if (now - this.sizedAt > 3000) this.measure();
    const cam = this.view.cam;
    // (A stick held to a side turns at a steady rate: a quarter turn in about a second.)
    if (pushed) (this.owed.x += this.stick.turn * 400 * dt), (this.owed.y += this.stick.pitch * 300 * dt);
    if (turning || pushed) {
      const k = 1 - Math.exp(-dt / 0.045);
      let ax = this.owed.x * k;
      let ay = this.owed.y * k;
      // (What is left is under a tenth of a pixel: given whole, and the turn is over.)
      if (Math.abs(this.owed.x - ax) + Math.abs(this.owed.y - ay) < 0.1) (ax = this.owed.x), (ay = this.owed.y);
      this.owed.x -= ax;
      this.owed.y -= ay;
      cam.look(ax, ay);
    }
    let f = 0, r = 0, u = 0;
    for (const key of this.held) {
      const m = MOVES[key];
      if (m) (f += m[0]), (r += m[1]), (u += m[2]);
    }
    // (The keys go at full speed whichever are held; a stick goes by how far it is pushed.)
    const want = new Vector3(f, r, u);
    if (want.lengthSq() > 0) want.normalize();
    want.add(new Vector3(this.stick.f, this.stick.r, this.stick.u));
    if (want.length() > 1) want.normalize();
    if (want.lengthSq() > 0) want.multiplyScalar(this.size * 0.35 * this.pace * (this.fast ? 4 : 1));
    this.vel.lerp(want, 1 - Math.exp(-dt / 0.09));
    if (want.lengthSq() === 0 && this.vel.length() < this.size * 0.002) this.vel.set(0, 0, 0);
    if (this.vel.lengthSq() > 0) {
      // Forward is where the eye looks, sideways is the screen's right, up and down are the world's.
      const by = new Vector3()
        .addScaledVector(cam.viewDir(), this.vel.x)
        .addScaledVector(new Vector3().setFromMatrixColumn(cam.camera.matrixWorld, 0), this.vel.y)
        .addScaledVector(new Vector3(0, 0, 1), this.vel.z);
      cam.move(by.multiplyScalar(dt));
    }
    this.view.requestRender();
  }
}

// Whether this device has keys or sticks to fly with: a computer has, and a headset; a phone or tablet has once a
// key was pressed on a keyboard joined to it.
let keysSeen = !isCoarse;
if (typeof window !== "undefined") window.addEventListener("keydown", (e) => e.isTrusted && e.key.length === 1 && (keysSeen = true), true);
export const canFly = (): boolean => keysSeen || isHeadset;
/** Whether this device has a keyboard (the button under the view cube is for those only). */
export const hasKeyboard = (): boolean => keysSeen;

const flies = new WeakMap<Viewport, Fly>();
/** The view's Fly mode (one per view, made when first asked for). */
export function flyOf(view: Viewport): Fly {
  let f = flies.get(view);
  if (!f) flies.set(view, (f = new Fly(view)));
  return f;
}
