// The loupe: a magnified circle by the pen's tip or a finger, showing what lies under it - the snap marks too.
// Asked for: "Lupa - genialne, chcę to" (a loupe where several snap points lie close together, so the one meant can
// be seen; a finger hides what it touches altogether).
// Settings > Touch: while drawing or dragging (the pen or a finger on the screen), also while the pen hovers, or
// never; and how much it magnifies.
//
// The picture is the view's own: copied out of its canvas right after each frame is drawn (a WebGL canvas keeps
// nothing once the frame has gone to the screen), around where the pointer is.

import { settings } from "../settings";
import type { PointAt } from "../view/input";
import type { Viewport } from "../view/viewport";

const SIZE = 128;
/** How far above the tip it sits (px): clear of a pen's tip; further for a finger, clear of the finger itself. */
const LIFT = { pen: 40, touch: 64, mouse: 40 };

export function attachLoupe(view: Viewport): (p: PointAt) => void {
  const box = document.createElement("canvas");
  box.className = "loupe";
  box.hidden = true;
  document.body.append(box);
  const g = box.getContext("2d")!;
  let at: PointAt = null;

  const paint = () => {
    if (!at) return;
    const c = view.canvas;
    const r = c.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const W = Math.round(SIZE * dpr);
    if (box.width !== W) (box.width = W), (box.height = W), (box.style.width = box.style.height = `${SIZE}px`);
    const k = c.width / r.width;
    const zoom = Math.max(1.5, Math.min(6, settings.value.loupeZoom || 3));
    const src = (SIZE / zoom) * k;
    g.save();
    g.clearRect(0, 0, W, W);
    g.beginPath();
    g.arc(W / 2, W / 2, W / 2 - dpr, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--bg") || "#2b2d31";
    g.fillRect(0, 0, W, W);
    g.imageSmoothingEnabled = zoom < 3;
    g.drawImage(c, at.x * k - src / 2, at.y * k - src / 2, src, src, 0, 0, W, W);
    // Where the tip is: a small cross.
    g.strokeStyle = "rgba(255,255,255,.85)";
    g.lineWidth = dpr;
    const m = W / 2;
    const a = 5 * dpr;
    const b = 11 * dpr;
    g.beginPath();
    g.moveTo(m - b, m), g.lineTo(m - a, m), g.moveTo(m + a, m), g.lineTo(m + b, m);
    g.moveTo(m, m - b), g.lineTo(m, m - a), g.moveTo(m, m + a), g.lineTo(m, m + b);
    g.stroke();
    g.restore();
    // Where it sits: above the tip, or below it near the top; kept on the screen.
    const x = r.left + at.x;
    const y = r.top + at.y;
    let top = y - LIFT[at.type] - SIZE;
    if (top < 4) top = y + LIFT[at.type];
    const left = Math.max(4, Math.min(window.innerWidth - SIZE - 4, x - SIZE / 2));
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
  };
  view.drawHooks.push(paint);

  return (p) => {
    const mode = settings.value.loupe;
    const show = !!p && p.type !== "mouse" && mode !== "off" && (mode === "always" || p.pressed);
    at = show ? p : null;
    box.hidden = !at;
    if (at) view.requestRender();
  };
}
