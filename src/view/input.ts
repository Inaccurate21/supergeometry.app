import { mouseChord, mouseDrag, settings } from "../settings";
import { isHeadset, isTouchDevice, pickTolerance } from "../device";
// One input model for mouse, touch and pen (see docs/ARCHITECTURE.md §5).

import type { Viewport } from "./viewport";

export interface ToolPointer {
  x: number;
  y: number;
  type: "mouse" | "pen" | "touch";
  shift: boolean;
  /** Ctrl/Cmd/Shift held at press: add to the selection. */
  add?: boolean;
  /** Pick tolerance in px; fingers are fat. */
  tol: number;
  /** A finger while "pen only" is on: it navigates and picks, never draws. */
  finger?: boolean;
}

export interface PointerHandler {
  /** Return true to capture the drag (e.g. grabbed a handle, started drawing). */
  down?(p: ToolPointer): boolean;
  drag?(p: ToolPointer): void;
  up?(p: ToolPointer): void;
  /** The captured drag was broken off (a second finger came down to pinch): undo it, place nothing. */
  breakOff?(): void;
  tap?(p: ToolPointer, count: number): void;
  hover?(p: ToolPointer | null): void;
  /** Right-click without dragging (e.g. end a line chain). */
  context?(p: ToolPointer): void;
  /**
   * The pointer moved past the tap slop without `down` capturing it: return
   * true to take this as a drag of what was under the press (`from`), so a
   * plain tap on the same thing still selects it.
   */
  dragStart?(from: ToolPointer): boolean;
  /**
   * A finger or pen pressed and held still: return true to take hold of what
   * is under it (it is picked now) - moved from here, the same touch drags
   * it (`dragStart`); lifted, it stays picked. False: the hold is the
   * right-click (`context`).
   */
  grab?(p: ToolPointer): boolean;
  /**
   * Pressed and held still (a mouse too, a little longer): where several things lie under it (a line drawn over
   * another, an edge behind a face), a list to choose from, as Fusion's Select Other. True: the list is up (the
   * press is done with); false: the hold goes on as before (grab, or the menu).
   */
  selectOther?(p: ToolPointer): boolean;
  /** Box (window) selection with mouse/pen; `final` on release. */
  box?(a: { x: number; y: number }, b: { x: number; y: number }, final: boolean, add: boolean): void;
  /** The box begun (`box` with `final` false) ends with none: a tap that slipped, a cancelled drag, a second finger. */
  boxCancel?(): void;
  /** A finger's drag on empty space draws the box too (instead of orbiting): a phone has no mouse to draw one. */
  boxByFinger?: boolean;
  /**
   * Pen only (Settings > Touch): a finger's tap, the pen being the one that draws - a tool that draws picks with
   * it instead (as its Select would). Without it the finger's tap is the tool's `tap`.
   */
  fingerTap?(p: ToolPointer, count: number): void;
}

/** Where the pen or a finger points, for the loupe (null: nowhere now). `pressed`: touching the screen. */
export type PointAt = { x: number; y: number; type: ToolPointer["type"]; pressed: boolean } | null;

// (A pencil's tip slides on the glass as it lands, as a finger rolls: it has a finger's room - it had 6.)
// (A pencil has more again, 14: its hard tip slides further on glass than a finger's pad rolls, and a tap made in
// passing - the hand already on its way - was still taken for a drag now and then.)
export const TAP_SLOP = { mouse: 4, pen: 14, touch: 10 };
/**
 * A tap that slipped: a pencil or a finger down and up again this quickly (ms), never further than this (px) from
 * where it landed, is a tap all the same - though it went past the room above and began to turn the view or draw a
 * box. The view is put back as it was and the tap is taken where it landed. (A tap with a pencil, its tip sliding a
 * little as it touched, turned the view a hair and picked nothing.)
 */
// (A pencil: twice the time and twice the reach of a finger. 300 ms and 22 px still lost taps made with the hand
// moving; a turn of the view meant as one is longer than 45 px or slower than 0.6 s.)
const SLIP_MS = { mouse: 0, pen: 600, touch: 300 };
const SLIP_REACH = { mouse: 0, pen: 45, touch: 22 };
/** Press and hold this long (ms), still, for the right-click menu. */
const HOLD_MS = 550;
const DOUBLE_TAP_MS = 350;
/** Fingers down together and all lifted again within this long (ms), none having moved: a tap of two or three fingers. */
const FINGER_TAP_MS = 350;
/** Two fingers move this far (px) before they move the view: under it they may be a tap, and the view stays still. */
const PINCH_SLOP = 8;
/**
 * Two fingers turn this far (rad, 20°) before the view rolls with them: fingers that pinch or slide turn a little
 * too. (It was 12°: one finger moved a little rolled the view.)
 */
const TWIST_START = 0.35;
/**
 * ...and each has gone at least this far (px) round the point between them. An angle alone says little when the
 * fingers are close together: 20° of two fingers a thumb's width apart is a few millimetres of one of them.
 */
const TWIST_REACH = 32;

interface Tracked {
  id: number;
  type: ToolPointer["type"];
  x0: number;
  y0: number;
  x: number;
  y: number;
  button: number;
  shift: boolean;
  /** When the finger touched (the event's own time). */
  at: number;
  /** The furthest it has been from where it landed (px). */
  far: number;
}

/** The length of the string a headset's ray pulls the view by (px): a hand's tremble stays inside it. */
const STRING = 7;
/**
 * A move of a headset's ray, less what stays inside the string: `slack` is where the ray is from the point it last
 * pulled from, and is kept up here. Nothing comes out while the ray stays within the string's length of that point.
 */
export function steadied(slack: { x: number; y: number }, dx: number, dy: number): [number, number] {
  slack.x += dx;
  slack.y += dy;
  const d = Math.hypot(slack.x, slack.y);
  if (d <= STRING) return [0, 0];
  const k = 1 - STRING / d;
  const out: [number, number] = [slack.x * k, slack.y * k];
  slack.x -= out[0];
  slack.y -= out[1];
  return out;
}

export class InputRouter {
  handler: PointerHandler = {};
  private pointers = new Map<number, Tracked>();
  private mode: "idle" | "pending" | "captured" | "orbit" | "pan" | "zoom" | "pinch" | "box" | "ended" | "rpending" = "idle";

  /** A tool is holding a drag (keys typed now go to it). */
  get dragging(): boolean {
    return this.mode === "captured";
  }
  /** The tool holding the drag has been told of a move since the press. */
  private moved = false;

  /**
   * A key the tool holding the drag used (a value typed while the handle is held): that changed the drag as a move
   * does. (Pressed and held still, a value typed, then Ctrl+Z: the typed value was taken back and the step before
   * undone too.)
   */
  keyed(): void {
    if (this.mode === "captured") this.moved = true;
  }

  /** The drag was finished from the keyboard: ignore the rest until release. */
  endDrag(): void {
    if (this.mode === "captured") this.mode = "ended";
  }

  /**
   * Something else is done meanwhile (Undo tapped with another finger): the drag a tool holds is broken off. True when
   * the tool took the drag back (it has a break-off of its own), false when it was let go or there was none, or it
   * had not moved yet. (A handle pressed and held still, then Ctrl+Z: the press was ended and nothing undone.)
   */
  breakDrag(): boolean {
    if (this.mode !== "captured") return false;
    const t = [...this.pointers.values()][0];
    const back = !!this.handler.breakOff && this.moved;
    if (this.handler.breakOff) this.handler.breakOff();
    else if (t) this.handler.up?.(this.tp(t));
    this.mode = "ended";
    return back;
  }
  private marquee = document.createElement("div");
  private modifiers = false;
  private penDown = false;
  private lastPinch: { d: number; cx: number; cy: number; a: number } | null = null;
  /**
   * Two fingers tapped on the view together (2), or three (3): Undo and Redo, as drawing apps on a tablet have
   * them. Set by the app.
   */
  fingerTap: ((fingers: number, x: number, y: number) => void) | null = null;
  /** The wheel pressed twice quickly without moving (as F: the view fitted). */
  middleDouble: (() => void) | null = null;
  private middleAt: { t: number; x: number; y: number; moved: boolean; second: boolean } | null = null;
  /**
   * Several fingers on the view: when the first of them came down, the most there were at once, whether any has
   * moved (then they move the view, and are no tap), how far the first two have turned about each other, and
   * whether the view rolls with them by now.
   */
  private many: { t0: number; most: number; moved: boolean; turned: number; rolling: boolean } | null = null;
  private lastTap = { t: 0, x: 0, y: 0, count: 0 };
  /** This finger came down again right after a tap there (see onDown). */
  private secondPress = false;
  /** This touch is a finger while the pen is the one that draws (Pen only): it moves the view, it picks. */
  private finger = false;
  /** A pen has touched the screen since the app opened ("auto" Pen only). */
  private penSeen = false;
  /** Told where the pen or a finger points (the loupe). */
  pointAt: ((p: PointAt) => void) | null = null;
  /** Pen only now: the pen draws, fingers don't. */
  penOnly(): boolean {
    const s = settings.value.penOnly;
    return s === "on" || (s === "auto" && this.penSeen);
  }

  constructor(private view: Viewport) {
    const el = view.canvas;
    el.style.touchAction = "none";
    this.marquee.id = "marquee";
    this.marquee.hidden = true;
    document.body.append(this.marquee);
    el.addEventListener("pointerdown", (e) => this.onDown(e));
    el.addEventListener("pointermove", (e) => this.onMove(e));
    // Some tablets' pens (a Samsung S Pen in some browsers) report hovering over the screen only as mouse
    // moves, with no pointer event: taken as the pen's hover, so snap marks show before it touches.
    el.addEventListener("mousemove", (e) => {
      if (e.timeStamp - this.lastPointerMove < 120 || this.pointers.size) return;
      const [x, y] = this.local(e as unknown as PointerEvent);
      this.hoverTo(x, y, isTouchDevice ? "pen" : "mouse", e.shiftKey);
    });
    el.addEventListener("pointerup", (e) => this.onUp(e));
    el.addEventListener("pointercancel", (e) => this.onCancel(e));
    // (The window left mid-press - another app, a dialog: whatever was held is let go.)
    window.addEventListener?.("blur", () => {
      for (const [id, t] of [...this.pointers]) this.onCancel({ pointerId: id, pointerType: t.type } as PointerEvent);
    });
    el.addEventListener("pointerleave", (e) => {
      // A hover still queued for the next frame would bring back what this clears.
      this.hoverAt = null;
      if (this.mode === "idle") this.pointAt?.(null);
      if (e.pointerType !== "touch" && this.mode === "idle") {
        this.lit = false;
        this.handler.hover?.(null);
      }
    });
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    el.addEventListener("wheel", (e) => this.onWheel(e), { passive: false });
    // Pressing the wheel: no browser autoscroll (on Windows it kept sliding the
    // view while the wheel was held). Middle-drag pans instead.
    el.addEventListener("mousedown", (e) => e.button === 1 && e.preventDefault());
    // (As pointer events: the canvas's own pointerdown holds back the mouse's mousedown.)
    el.addEventListener("pointerdown", (e) => {
      if (e.button !== 1 || e.pointerType !== "mouse") return;
      // Two presses of the wheel close together in time and place, neither of them a drag: the view fitted (when
      // the second is let go - the press itself starts a pan, which would stop the fitting's camera move).
      const was = this.middleAt;
      const second = !!was && !was.moved && e.timeStamp - was.t < 400 && Math.hypot(e.clientX - was.x, e.clientY - was.y) < 8;
      this.middleAt = { t: e.timeStamp, x: e.clientX, y: e.clientY, moved: false, second };
    });
    el.addEventListener("pointermove", (e) => {
      const was = this.middleAt;
      if (was && (e.buttons & 4) && Math.hypot(e.clientX - was.x, e.clientY - was.y) >= 8) was.moved = true;
    });
    el.addEventListener("pointerup", (e) => {
      const was = this.middleAt;
      if (e.button !== 1 || !was?.second) return;
      this.middleAt = null;
      if (!was.moved) setTimeout(() => this.middleDouble?.(), 0);
    });
    el.addEventListener("auxclick", (e) => e.button === 1 && e.preventDefault());
    // Stop iPad Safari's own gestures (Scribble, magnifier, page zoom) on the canvas.
    el.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
    el.addEventListener("gesturestart", (e) => e.preventDefault());
  }

  private local(e: PointerEvent | WheelEvent): [number, number] {
    const r = this.view.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  private tp(t: Tracked): ToolPointer {
    return { x: t.x, y: t.y, type: t.type, shift: t.shift, add: this.modifiers, tol: pickTolerance(t.type), ...(this.finger ? { finger: true } : {}) };
  }

  private onDown(e: PointerEvent): void {
    const type = e.pointerType as ToolPointer["type"];
    // Down already: its release never came (a dialog opened, the window was left mid-drag). What it began ends first,
    // as if the system had taken it - the tool was pressed again with its last drag still going.
    if (this.pointers.has(e.pointerId)) this.onCancel(e);
    // Palm rejection: while the pen touches the screen, ignore fingers.
    if (type === "touch" && this.penDown) return;
    // A finger after the mouse (a touch screen with a mouse too): what the mouse lit goes dark. (It stayed lit until
    // the mouse moved.)
    if (type === "touch" && this.lit) {
      this.lit = false;
      this.hoverAt = null;
      this.handler.hover?.(null);
    }
    if (type === "pen") {
      this.penDown = true;
      this.penSeen = true;
      // A palm already resting when the pen lands: let go of it as if the system had taken it - the pen is what
      // draws. (The pen was ignored: its stroke turned the view or drew a box, and the palm lifted was a tap.)
      for (const q of [...this.pointers.values()]) if (q.type === "touch") this.onCancel({ pointerId: q.id, pointerType: "touch" } as PointerEvent);
    }
    // A mouse (or pen) press whose letting go never came (released off the window, over a menu, the app left a moment):
    // let go of it now - else it stays as held, and the view seems stuck until Esc.
    if (type !== "touch") for (const [id, old] of [...this.pointers]) if (old.type !== "touch" && id !== e.pointerId) this.onCancel({ pointerId: id, pointerType: old.type } as PointerEvent);
    try {
      this.view.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic/expired pointers can't be captured; tracking still works.
    }
    const [x, y] = this.local(e);
    const t: Tracked = { id: e.pointerId, type, x0: x, y0: y, x, y, button: e.button, shift: e.shiftKey, at: e.timeStamp, far: 0 };
    this.pointers.set(e.pointerId, t);
    // A finger down again just after a tap, where the tap was (a double tap, the second one held): dragged, it moves
    // the view (or zooms it) as two fingers would - one hand free (Settings > Touch).
    this.secondPress = type === "touch" && this.pointers.size === 1 && settings.value.touchDoubleDrag !== "off" && e.timeStamp - this.lastTap.t < DOUBLE_TAP_MS + 150 && Math.hypot(x - this.lastTap.x, y - this.lastTap.y) < 40;

    if (type === "touch" && this.pointers.size === 2) {
      // Second finger: abandon whatever the first finger was doing and pinch.
      if (this.mode === "captured") {
        if (this.handler.breakOff) this.handler.breakOff();
        else this.handler.up?.(this.tp(t));
      }
      if (this.mode === "box") this.boxOff();
      this.pointAt?.(null);
      this.mode = "pinch";
      this.lastPinch = this.pinchState();
      const first = [...this.pointers.values()][0];
      this.many = { t0: first.at, most: 2, moved: Math.hypot(first.x - first.x0, first.y - first.y0) >= PINCH_SLOP, turned: 0, rolling: false };
      return;
    }
    if (this.pointers.size > 1) {
      if (type === "touch" && this.many) this.many.most = Math.max(this.many.most, this.pointers.size);
      return;
    }

    // Mouse: which drags turn, move and zoom the view is a setting (Settings > Mouse). As it comes: right-drag
    // orbits, middle-drag (or shift+right) pans, alt+left orbits (trackpads).
    // (The S Pen's button acts as a mouse's right / middle button - src/penButton.ts, pointer 88: always so, whatever the preset.)
    const nav = type !== "mouse" ? null : e.pointerId === 88 ? (e.button === 2 ? "right" : e.button === 1 ? "pan" : null) : mouseDrag(settings.value.mouse, e.button, { shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, alt: e.altKey });
    if (nav) {
      // Right button: a drag orbits, a click is a "context" action (decided on move/up).
      this.mode = nav === "right" ? "rpending" : nav;
      this.navBase = nav === "right" ? null : nav;
      return;
    }
    this.modifiers = e.ctrlKey || e.metaKey || e.shiftKey;
    // Pen only: a finger draws nothing and takes hold of nothing - it moves the view and picks.
    this.finger = type === "touch" && this.penOnly();
    if (!this.finger && this.handler.down?.(this.tp(t))) {
      this.mode = "captured";
      this.moved = false;
      this.point(t, true);
      return;
    }
    this.mode = "pending";
    this.held = false;
    // Fingers, pens and a headset's controller have no right button: press
    // and hold still is the right-click (the same menu). (A headset's browser
    // may report its controller as a mouse.)
    const touchHold = (type !== "mouse" || isHeadset) && !!this.handler.context;
    if (!this.plainTaps && !this.secondPress && (touchHold || this.handler.selectOther)) {
      clearTimeout(this.holdTimer);
      this.holdTimer = setTimeout(() => {
        if (this.mode !== "pending" || this.pointers.get(t.id) !== t || this.pointers.size !== 1) return;
        if (Math.hypot(t.x - t.x0, t.y - t.y0) >= TAP_SLOP[t.type]) return;
        // Several things under it: which one, from a list (Select Other).
        if (this.handler.selectOther?.(this.tp(t))) {
          this.mode = "ended";
          navigator.vibrate?.(12);
          return;
        }
        if (!touchHold) return;
        // Taken hold of: the touch goes on (a move from here drags it, a lift leaves it picked).
        if (!this.finger && this.handler.grab?.(this.tp(t))) {
          this.held = true;
          navigator.vibrate?.(12);
          return;
        }
        this.mode = "ended";
        navigator.vibrate?.(12);
        this.handler.context?.(this.tp(t));
      }, type === "mouse" && !isHeadset ? HOLD_MS + 250 : HOLD_MS);
    }
  }

  /**
   * Press-and-hold is not looked for: a press however long is a tap when it lifts. The tutorial's - a beginner
   * presses slowly and waits, and a hold (which takes hold of what is under it, or opens its menu) was no tap:
   * the lit spot did nothing.
   */
  plainTaps = false;
  private holdTimer: ReturnType<typeof setTimeout> | undefined;
  /** This touch took hold of what was under it (see `grab`): lifted without moving, it is not a tap. */
  private held = false;

  /** When a pointer last moved (the mouse moves a browser adds after it are not a second hover). */
  private lastPointerMove = -1e9;

  /** The pointer over the view, nothing pressed: the tool shows what a tap would do. */
  private hoverTo(x: number, y: number, type: ToolPointer["type"], shift: boolean): void {
    if (this.mode !== "idle") return;
    if (this.pointAt) this.pointAt(type === "mouse" ? null : { x, y, type, pressed: false });
    // At most one hover pick per frame: mice report far more often than the screen redraws.
    this.hoverAt = { x, y, type, shift, tol: pickTolerance(type) };
    this.hoverFrame ||= requestAnimationFrame(() => {
      this.hoverFrame = 0;
      if (this.hoverAt && this.mode === "idle") {
        // Hovering (not a tap): picks skip the slower near-miss search.
        this.view.hovering = true;
        this.lit = true;
        try {
          this.handler.hover?.(this.hoverAt);
        } finally {
          this.view.hovering = false;
        }
      }
    });
  }

  private onMove(e: PointerEvent): void {
    this.lastPointerMove = e.timeStamp;
    const [x, y] = this.local(e);
    const t0 = this.pointers.get(e.pointerId);
    // (A mouse moved with no button down while it is still taken as pressed: its letting go was missed.)
    if (t0 && e.pointerType === "mouse" && e.buttons === 0) return this.onCancel(e);
    const t = t0;
    if (!t) {
      // A pen hovering while the hand rests on the screen: the palm's touch is let go (it is no gesture), so the
      // pen's hover still shows what it is over.
      if (e.pointerType === "pen" && this.pointers.size && [...this.pointers.values()].every((p) => p.type === "touch") && (this.mode === "pending" || this.mode === "orbit")) {
        clearTimeout(this.holdTimer);
        this.pointers.clear();
        this.mode = "idle";
      }
      // A finger can't hover: a "touch" that moves with nothing pressed is a pen some tablets report as a finger.
      if (e.pointerType === "touch" && (this.penDown || e.buttons)) return;
      this.hoverTo(x, y, e.pointerType === "touch" ? "pen" : ((e.pointerType || "mouse") as ToolPointer["type"]), e.shiftKey);
      return;
    }
    const dx = x - t.x;
    const dy = y - t.y;
    t.x = x;
    t.y = y;
    t.shift = e.shiftKey;
    t.far = Math.max(t.far, Math.hypot(x - t.x0, y - t.y0));

    // A middle drag with another button held too (some programs' way to turn or zoom): what the preset says for
    // it, and back to the middle button's own once that button is let go.
    if (t.type === "mouse" && t.button === 1 && this.navBase && (this.mode === "orbit" || this.mode === "pan" || this.mode === "zoom")) {
      this.mode = mouseChord(settings.value.mouse, e.buttons) ?? this.navBase;
    }
    switch (this.mode) {
      case "rpending":
        if (Math.hypot(x - t.x0, y - t.y0) >= TAP_SLOP.mouse) this.mode = "orbit";
        return;
      case "pending": {
        if (Math.hypot(x - t.x0, y - t.y0) < TAP_SLOP[t.type]) return;
        if (this.secondPress) {
          // (The double tap's second finger, dragged: the view moves - no box, nothing dragged.)
          this.mode = settings.value.touchDoubleDrag === "zoom" ? "zoom" : "pan";
          this.lastTap.t = 0;
          if (this.mode === "pan") this.view.cam.pan(x - t.x0, y - t.y0, this.view.height);
          this.view.requestRender();
          return;
        }
        if (this.finger) {
          // (Pen only: a finger's drag moves the view - never a box, never what is under it.)
          this.mode = settings.value.penOnlyDrag === "pan" ? "pan" : "orbit";
          this.slipFrom = this.mode === "orbit" ? this.view.cam.mark() : null;
          return;
        }
        if (this.handler.dragStart?.({ ...this.tp(t), x: t.x0, y: t.y0 })) {
          this.mode = "captured";
          this.moved = true;
          this.handler.drag?.(this.tp(t));
          return;
        }
        // Mouse/pen drag on empty space = box selection; a finger orbits.
        this.mode = (t.type !== "touch" || this.handler.boxByFinger) && this.handler.box ? "box" : "orbit";
        // (The view as it is now: a tap that slipped puts it back - see SLIP_MS.)
        this.slipFrom = this.mode === "orbit" ? this.view.cam.mark() : null;
        this.owed = { x: 0, y: 0 };
        this.slack = { x: 0, y: 0 };
        return;
      }
      case "box": {
        const a = { x: t.x0, y: t.y0 };
        const b = { x, y };
        const r = this.view.canvas.getBoundingClientRect();
        Object.assign(this.marquee.style, {
          left: `${r.left + Math.min(a.x, b.x)}px`,
          top: `${r.top + Math.min(a.y, b.y)}px`,
          width: `${Math.abs(b.x - a.x)}px`,
          height: `${Math.abs(b.y - a.y)}px`,
        });
        this.marquee.hidden = false;
        // Right to left takes whatever it touches: drawn dashed.
        this.marquee.classList.toggle("touching", b.x < a.x);
        this.handler.box?.(a, b, false, this.modifiers);
        return;
      }
      case "captured":
        this.moved = true;
        this.handler.drag?.(this.tp(t));
        this.point(t, true);
        return;
      case "orbit": {
        // A headset's controller ray trembles in the hand. A trigger held still must hold the view still: the ray
        // pulls the view as on a short string, so nothing moves until it has gone further than the string is long,
        // and a tremble inside that does nothing. What it does pull is followed a third of the way at each move, so
        // a sweep is smooth and still arrives in full a moment later.
        if (isHeadset) {
          const [sx, sy] = steadied(this.slack, dx, dy);
          this.owed.x += sx;
          this.owed.y += sy;
          const ax = this.owed.x * 0.3;
          const ay = this.owed.y * 0.3;
          this.owed.x -= ax;
          this.owed.y -= ay;
          this.view.cam.orbit(ax, ay);
        } else this.view.cam.orbit(dx, dy);
        this.view.requestRender();
        return;
      }
      case "pan":
        this.view.cam.pan(dx, dy, this.view.height);
        this.view.requestRender();
        return;
      case "zoom":
        // Dragged down: further away. About where the drag began.
        this.view.cam.zoom(Math.exp(dy * 0.01), this.view.worldUnder(t.x0, t.y0));
        this.view.requestRender();
        return;
      case "pinch": {
        const m = this.many;
        // Fingers that have not moved yet may be a tap (Undo, Redo): the view stays still under them. Once one has
        // moved they move the view, from where they are by then - not at a jump.
        if (m && !m.moved) {
          if (![...this.pointers.values()].some((q) => Math.hypot(q.x - q.x0, q.y - q.y0) >= PINCH_SLOP)) return;
          m.moved = true;
          this.lastPinch = this.pinchState();
          // (How far they have turned is counted from where they came down, not from here.)
          const [a, b] = [...this.pointers.values()];
          const turn = (this.lastPinch?.a ?? 0) - Math.atan2(b.y0 - a.y0, b.x0 - a.x0);
          if (this.lastPinch) m.turned = Math.atan2(Math.sin(turn), Math.cos(turn));
          return;
        }
        const s = this.pinchState();
        if (!s) return;
        // (One of three fingers lifted: the two left go on from where they are. They did nothing until all were lifted.)
        if (!this.lastPinch) {
          this.lastPinch = s;
          return;
        }
        this.view.cam.pan(s.cx - this.lastPinch.cx, s.cy - this.lastPinch.cy, this.view.height);
        if (s.d > 0 && this.lastPinch.d > 0) {
          this.view.cam.zoom(this.lastPinch.d / s.d, this.view.worldUnder(s.cx, s.cy));
        }
        // Twisted: the view rolls with the fingers, about the point between them, as paper turned under them. Only
        // a twist meant as one - fingers that pinch or slide turn a little as they go.
        if (m) {
          let da = s.a - this.lastPinch.a;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          m.turned += da;
          if (!m.rolling && Math.abs(m.turned) > TWIST_START && Math.abs(m.turned) * (s.d / 2) > TWIST_REACH) {
            m.rolling = true;
            // (From here on: it does not jump to catch up with what was turned before it was taken for a twist.)
            da = 0;
          }
          if (m.rolling && da) this.view.cam.twist(da, s.cx - this.view.width / 2, s.cy - this.view.height / 2, this.view.height);
        }
        this.lastPinch = s;
        this.view.requestRender();
        return;
      }
    }
  }

  private onUp(e: PointerEvent): void {
    clearTimeout(this.holdTimer);
    const t = this.pointers.get(e.pointerId);
    if (e.pointerType === "pen") this.penDown = false;
    if (!t) return;
    this.pointers.delete(e.pointerId);
    if (this.mode === "pinch") {
      // Lifting one finger of a pinch must not orbit with the remaining one.
      if (this.pointers.size > 0) {
        this.lastPinch = null;
        return;
      }
      this.mode = "idle";
      const m = this.many;
      this.many = null;
      if (!m) return;
      // All of them up again at once, none having moved: a tap of two fingers or of three. (Not in the tutorial:
      // its taps are the lit ones.)
      if (!m.moved && (m.most === 2 || m.most === 3) && e.timeStamp - m.t0 < FINGER_TAP_MS && !this.plainTaps) this.fingerTap?.(m.most, t.x0, t.y0);
      // A view rolled by hand and let go near level, or near a quarter turn, goes there.
      else if (m.rolling) {
        this.view.cam.settleRoll();
        this.view.requestRender();
      }
      return;
    }
    if (this.pointers.size > 0) return;
    let mode = this.mode;
    this.mode = "idle";
    // A tap that slipped (see SLIP_MS): the view back as it was, no box, and the tap where it landed.
    if ((mode === "orbit" || mode === "box") && t.button === 0 && e.timeStamp - t.at < SLIP_MS[t.type] && t.far < SLIP_REACH[t.type]) {
      if (mode === "orbit" && this.slipFrom) {
        this.view.cam.animate = false;
        this.view.cam.back(this.slipFrom);
        this.view.cam.animate = true;
        this.view.requestRender();
      }
      if (mode === "box") this.boxOff();
      t.x = t.x0;
      t.y = t.y0;
      mode = "pending";
    }
    this.slipFrom = null;
    if (mode === "captured") this.handler.up?.(this.tp(t));
    this.pointAt?.(null);
    if (mode === "pending" && !this.held) this.emitTap(t);
    // Held still on a face, an edge or a sketch's shape (it took hold of it: picked, ready to be dragged) and
    // lifted where it was: the right-click's menu for it, by the finger - a press and hold was the right-click
    // everywhere but on these.
    else if (mode === "pending" && this.held) this.handler.context?.(this.tp(t));
    this.held = false;
    if (mode === "rpending") {
      // The browser's own menu comes after the release, aimed at whatever is under the pointer by then: the
      // tool list just opened there, not the canvas. Swallow that one.
      const swallow = (ev: Event) => ev.preventDefault();
      document.addEventListener("contextmenu", swallow, { capture: true, once: true });
      setTimeout(() => document.removeEventListener("contextmenu", swallow, { capture: true }), 500);
      this.handler.context?.(this.tp(t));
    }
    if (mode === "box") {
      this.marquee.hidden = true;
      // (On a touch screen every tap adds to what's picked: a box does too.)
      this.handler.box?.({ x: t.x0, y: t.y0 }, { x: t.x, y: t.y }, true, this.modifiers || t.type === "touch");
    }
  }

  private onCancel(e: PointerEvent): void {
    clearTimeout(this.holdTimer);
    if (e.pointerType === "pen") this.penDown = false;
    const t = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    // (A finger of a pinch taken away is no tap of two fingers when the other lifts: that would be Undo.)
    if (t && this.many) this.many.moved = true;
    if (this.pointers.size === 0) {
      this.pointAt?.(null);
      // (The system took the touch - a pulled-down notification, another app: the drag is broken off as for a second
      // finger, nothing placed. It was let go where the finger was, a half-done move kept.)
      if (this.mode === "captured" && t) {
        if (this.handler.breakOff) this.handler.breakOff();
        else this.handler.up?.(this.tp(t));
      }
      if (this.mode === "box") this.boxOff();
      this.mode = "idle";
      this.many = null;
      this.slipFrom = null;
      this.held = false;
    }
  }

  /** The box begun is called off: its frame hidden, the tool told. */
  private boxOff(): void {
    this.marquee.hidden = true;
    this.handler.boxCancel?.();
  }

  /** What the press that began this drag of the view does by itself (see the chord above). */
  private navBase: "orbit" | "pan" | "zoom" | null = null;
  private hoverAt: ToolPointer | null = null;
  private hoverFrame = 0;
  /** A mouse or a pen hovering has lit something (see `hover`). */
  private lit = false;

  /** The view when a drag began to turn it (for a tap that slipped). */
  private slipFrom: ReturnType<Viewport["cam"]["mark"]> | null = null;
  /** Turning not yet given to the view (a headset's steadied turn). */
  private owed = { x: 0, y: 0 };
  /** How far the ray is from where it last pulled the view (a headset's steadied turn). */
  private slack = { x: 0, y: 0 };

  private emitTap(t: Tracked): void {
    // By when the finger came down, not when the tap is handled: the first tap
    // of a double tap can open a tool that takes a while (Extrude on a shape),
    // and the second, handled after it, counted as a tap on its own.
    const now = t.at;
    const near = Math.hypot(t.x - this.lastTap.x, t.y - this.lastTap.y) < 20;
    const count = now - this.lastTap.t < DOUBLE_TAP_MS && near ? this.lastTap.count + 1 : 1;
    this.lastTap = { t: now, x: t.x, y: t.y, count };
    if (this.finger) {
      // (Pen only: the finger picks; or does nothing - Settings > Touch.)
      if (settings.value.penOnlyTap === "none") return;
      if (this.handler.fingerTap) return this.handler.fingerTap(this.tp(t), count);
    }
    this.handler.tap?.(this.tp(t), count);
  }

  /** The loupe told where a pen or finger is, as it draws or drags (it is no help to a mouse). */
  private point(t: Tracked, pressed: boolean): void {
    if (this.pointAt && t.type !== "mouse") this.pointAt({ x: t.x, y: t.y, type: t.type, pressed });
  }

  /** The first two fingers: how far apart, the point between them, and which way the second lies from the first (rad, clockwise on the screen). */
  private pinchState(): { d: number; cx: number; cy: number; a: number } | null {
    const pts = [...this.pointers.values()];
    if (pts.length < 2) return null;
    const [a, b] = pts;
    return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, a: Math.atan2(b.y - a.y, b.x - a.x) };
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault();
    // Wheel held down (panning): a press on the wheel can tilt it, and a tilted
    // wheel repeats sideways scrolls for as long as it's held - the view slid
    // off to one side without stopping. Only the drag pans meanwhile.
    if (e.buttons & 4 || this.mode === "pan" || this.mode === "orbit" || this.mode === "zoom") return;
    const [x, y] = this.local(e);
    if (e.ctrlKey || !isTrackpadPan(e)) {
      // Mouse wheel, or trackpad pinch (reported as ctrl+wheel).
      // (The wheel's way round is a setting; a trackpad's pinch is not a wheel.)
      // (A wheel that counts in lines - Firefox's - or in pages: the pixels a wheel that counts in pixels gives for the
      // same turn, 100 a notch of 3 lines. Taken as pixels, a notch zoomed half a percent there.)
      const px = e.deltaY * (e.deltaMode === 1 ? 100 / 3 : e.deltaMode === 2 ? this.view.height : 1);
      const factor = Math.exp(px * (e.ctrlKey ? 0.01 : wheelRate()));
      this.view.cam.zoom(factor, this.view.worldUnder(x, y));
    } else {
      this.view.cam.pan(-e.deltaX, -e.deltaY, this.view.height);
    }
    this.view.requestRender();
  }
}

/** How much a pixel of the wheel zooms: the zoom factor setting (50: as it always was), the way round as set. */
export function wheelRate(): number {
  const z = Math.min(100, Math.max(3, Number(settings.value.zoomFactor) || 50));
  return (settings.value.wheelReverse ? -0.0015 : 0.0015) * (z / 50);
}

/** Trackpads send pixel deltas with horizontal components; wheels send lines or big steps. */
function isTrackpadPan(e: WheelEvent): boolean {
  return e.deltaMode === 0 && e.deltaX !== 0;
}
