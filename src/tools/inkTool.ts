// Notes by hand on the model (More › Notes by hand): a pen, finger or mouse draws on the bodies' faces - each stroke
// lies on the surface it was drawn over (lifted a hair off it, so it is not hidden in it), in a colour and width of
// one's choosing. Strokes are kept in the project (doc.ink), shown over the model, and can be hidden or wiped.
// Drawn over empty space a stroke stays on the plane through where it started, facing the view.

import { BufferGeometry, Float32BufferAttribute, Group, Line, LineBasicMaterial, Vector3 } from "three";
import type { ProjectDoc, Vec3 } from "../doc/types";
import type { ToolPointer } from "../view/input";
import type { Viewport } from "../view/viewport";
import type { AppContext, Tool } from "./tool";
import { newId } from "../doc/store";

export interface InkStroke {
  id: string;
  color: string;
  /** Pixels on screen. */
  width: number;
  /** x, y, z, x, y, z… */
  points: number[];
}

/** Points closer together than this (in world units) are dropped while drawing: a stroke of a few hundred, not thousands. */
export function thin(points: number[], min: number): number[] {
  if (points.length <= 6) return points.slice();
  const out = points.slice(0, 3);
  for (let i = 3; i < points.length; i += 3) {
    const n = out.length;
    const d = Math.hypot(points[i] - out[n - 3], points[i + 1] - out[n - 2], points[i + 2] - out[n - 1]);
    if (d >= min || i === points.length - 3) out.push(points[i], points[i + 1], points[i + 2]);
  }
  return out;
}

/** The strokes drawn over the model (once per change of the project or of the "show" switch). */
const shown = new WeakMap<Viewport, Group>();
export function showInk(view: Viewport, doc: ProjectDoc): void {
  let g = shown.get(view);
  if (g) {
    view.overlay.remove(g);
    g.traverse((o) => {
      if (o instanceof Line) (o.geometry.dispose(), (o.material as LineBasicMaterial).dispose());
    });
  }
  g = new Group();
  g.name = "ink";
  g.visible = !doc.inkHidden;
  for (const s of doc.ink ?? []) {
    if (s.points.length < 6) continue;
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(s.points, 3));
    const line = new Line(geo, new LineBasicMaterial({ color: s.color, linewidth: s.width, depthTest: true }));
    line.renderOrder = 6;
    line.userData.ink = s.id;
    g.add(line);
  }
  shown.set(view, g);
  view.overlay.add(g);
  view.requestRender();
}

export const INK_COLOURS = ["#ff3b30", "#ffcc00", "#34c759", "#0a84ff", "#ffffff", "#111111"];
const INK_NAMES = ["Red", "Yellow", "Green", "Blue", "White", "Black"];

export class InkTool implements Tool {
  readonly id = "ink";
  private stroke: number[] | null = null;
  private plane: { at: Vector3; normal: Vector3 } | null = null;
  private live: Line | null = null;
  color = INK_COLOURS[0];
  width = 3;
  /** Wipe: a tap or drag over a stroke takes it away. */
  erase = false;

  constructor(private app: AppContext) {}

  enter(): void {
    this.show();
  }

  private show(): void {
    const ui = this.app.ui;
    ui.showPanel({
      title: "Notes by hand",
      items: [
        { type: "choice", label: "Colour", value: this.color, options: INK_COLOURS.map((c, i) => ({ id: c, label: INK_NAMES[i] })), onChange: (v: string) => ((this.color = v), (this.erase = false)) },
        { type: "choice", label: "Width", value: String(this.width), options: [["2", "Thin"], ["3", "Medium"], ["6", "Thick"]].map(([id, label]) => ({ id, label })), onChange: (v: string) => (this.width = Number(v)) },
        { type: "toggle", label: "Wipe", value: this.erase, onChange: (v: boolean) => (this.erase = v) },
        { type: "toggle", label: "Show notes", value: !this.app.store.doc.inkHidden, onChange: (v: boolean) => this.app.store.commit((d) => void (d.inkHidden = v ? undefined : true)) },
        { type: "button", label: "Wipe all notes", icon: "trash", onClick: () => this.app.store.commit((d) => void delete d.ink) },
      ],
      onDone: () => this.app.setTool(null),
      onCancel: () => this.app.setTool(null),
    });
    this.app.ui.passingHint("Draw on the model with the pen, a finger or the mouse");
  }

  /** Where a pointer point lies: on a face under it, else on the stroke's plane (or one through the view's middle). */
  private where(p: ToolPointer): Vector3 | null {
    const view = this.app.view;
    const hit = view.pick(p.x, p.y, { bodies: true, edges: false, curves: false, planes: false });
    const ray = view.rayAt(p.x, p.y);
    if (hit && hit.kind === "face") {
      const pt = new Vector3(...(hit.point as Vec3));
      // (A hair towards the eye: drawn on the face, not in it.)
      if (ray) pt.addScaledVector(ray.direction, -view.cam.worldPerPixel(view.height) * 1.5);
      if (!this.plane) this.plane = { at: pt.clone(), normal: view.cam.viewDir().negate() };
      return pt;
    }
    if (!ray) return null;
    if (!this.plane) this.plane = { at: view.cam.target.clone(), normal: view.cam.viewDir().negate() };
    const denom = this.plane.normal.dot(ray.direction);
    if (Math.abs(denom) < 1e-9) return null;
    const t = this.plane.at.clone().sub(ray.origin).dot(this.plane.normal) / denom;
    return ray.origin.clone().addScaledVector(ray.direction, t);
  }

  down(p: ToolPointer): boolean {
    if (p.finger) return false;
    if (this.erase) return (this.wipeAt(p), true);
    this.plane = null;
    const at = this.where(p);
    if (!at) return false;
    this.stroke = [at.x, at.y, at.z];
    return true;
  }

  drag(p: ToolPointer): void {
    if (this.erase) return this.wipeAt(p);
    if (!this.stroke) return;
    const at = this.where(p);
    if (!at) return;
    this.stroke.push(at.x, at.y, at.z);
    const view = this.app.view;
    if (this.live) (view.overlay.remove(this.live), this.live.geometry.dispose());
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(this.stroke, 3));
    this.live = new Line(geo, new LineBasicMaterial({ color: this.color, linewidth: this.width }));
    this.live.renderOrder = 6;
    view.overlay.add(this.live);
    view.requestRender();
  }

  up(): void {
    const view = this.app.view;
    if (this.live) (view.overlay.remove(this.live), this.live.geometry.dispose(), (this.live = null));
    const s = this.stroke;
    this.stroke = null;
    if (!s || s.length < 6) return;
    const stroke: InkStroke = { id: newId("ink"), color: this.color, width: this.width, points: thin(s, view.cam.worldPerPixel(view.height) * 2).map((v) => Math.round(v * 1000) / 1000) };
    this.app.store.commit((d) => void (d.ink = [...(d.ink ?? []), stroke]));
  }

  /** The stroke nearest the pointer (within a few pixels on screen) taken away. */
  private wipeAt(p: ToolPointer): void {
    const doc = this.app.store.doc;
    const view = this.app.view;
    const tol = Math.max(8, p.tol);
    const hit = (doc.ink ?? []).find((s) => {
      for (let i = 0; i < s.points.length; i += 3) {
        const q = view.toScreen([s.points[i], s.points[i + 1], s.points[i + 2]]);
        if (q && Math.hypot(q[0] - p.x, q[1] - p.y) <= tol) return true;
      }
      return false;
    });
    if (hit) this.app.store.commit((d) => void (d.ink = (d.ink ?? []).filter((s) => s.id !== hit.id)));
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    if (this.live) (this.app.view.overlay.remove(this.live), (this.live = null));
    this.app.ui.showPanel(null);
    this.app.ui.passingHint(null);
  }
}
