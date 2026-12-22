// Several views at once: beside the main view, one or three more - from the top, the front and the right - drawn
// flat (orthographic) each time the main view is drawn. Linked: they look at the main view's middle at its scale,
// so panning and zooming moves all of them together; not linked: each keeps the whole model in view. A tap on one
// turns the main view to look from there.
//
// They are drawn by the main view's own renderer, before the main picture (into a corner of its canvas, copied out
// at once): no second WebGL context, no second copy of the model on the graphics card.

import { OrthographicCamera, Vector3 } from "three";
import type { Viewport } from "./viewport";
import { tr } from "../i18n";

export type MultiLayout = 1 | 2 | 4;
interface Pane {
  label: string;
  /** From the target towards the eye. */
  normal: [number, number, number];
  up: [number, number, number];
  canvas: HTMLCanvasElement;
  box: HTMLElement;
}

const SIDES: Omit<Pane, "canvas" | "box">[] = [
  { label: "Top", normal: [0, 0, 1], up: [0, 1, 0] },
  { label: "Front", normal: [0, -1, 0], up: [0, 0, 1] },
  { label: "Right", normal: [1, 0, 0], up: [0, 0, 1] },
];

/** The camera of a pane: flat, looking along -normal at `target`, `height` world units tall on screen. */
export function paneCamera(normal: readonly number[], up: readonly number[], target: Vector3, height: number, aspect: number, far: number): OrthographicCamera {
  const h = height / 2;
  const cam = new OrthographicCamera(-h * aspect, h * aspect, h, -h, -far, far);
  cam.up.set(up[0], up[1], up[2]);
  cam.position.copy(target).add(new Vector3(normal[0], normal[1], normal[2]).multiplyScalar(far / 2));
  cam.lookAt(target);
  cam.updateMatrixWorld();
  return cam;
}

export class MultiView {
  private root: HTMLElement | null = null;
  private panes: Pane[] = [];
  private hook = () => this.draw();
  layout: MultiLayout = 1;
  linked = true;

  constructor(private view: Viewport) {}

  get count(): number {
    return this.panes.length;
  }

  set(layout: MultiLayout, linked = this.linked): void {
    this.layout = layout;
    this.linked = linked;
    this.root?.remove();
    this.root = null;
    this.panes = [];
    this.view.frameHooks.delete(this.hook);
    if (layout > 1) {
      const root = document.createElement("div");
      root.className = `multi-view multi-${layout}`;
      for (const s of SIDES.slice(0, layout - 1)) {
        const box = document.createElement("button");
        box.className = "multi-pane";
        box.title = tr("Look from here in the main view");
        const canvas = document.createElement("canvas");
        const label = document.createElement("span");
        label.className = "multi-label";
        label.textContent = tr(s.label);
        box.append(canvas, label);
        box.addEventListener("click", () => {
          this.view.cam.lookAlong(s.normal);
          this.view.requestRender();
        });
        root.append(box);
        this.panes.push({ ...s, canvas, box });
      }
      document.body.append(root);
      this.root = root;
      this.view.frameHooks.add(this.hook);
    }
    this.view.requestRender();
  }

  private draw(): void {
    const r = this.view.renderer;
    const gl = r.domElement;
    const ratio = r.getPixelRatio();
    const cam = this.view.cam;
    const box = this.view.bounds();
    const size = box.isEmpty() ? new Vector3(100, 100, 100) : box.getSize(new Vector3());
    const centre = box.isEmpty() ? new Vector3() : box.getCenter(new Vector3());
    const far = Math.max(size.length() * 4, cam.distance * 4, 1000);
    const mainHeight = cam.worldPerPixel(gl.clientHeight || 1) * (gl.clientHeight || 1);
    const prevTarget = r.getRenderTarget();
    for (const p of this.panes) {
      const w = Math.max(1, p.canvas.clientWidth);
      const h = Math.max(1, p.canvas.clientHeight);
      if (w > gl.clientWidth || h > gl.clientHeight) continue;
      const pw = Math.round(w * ratio);
      const ph = Math.round(h * ratio);
      if (p.canvas.width !== pw || p.canvas.height !== ph) ((p.canvas.width = pw), (p.canvas.height = ph));
      // (Not linked: the model's whole size, seen from that side, with a margin.)
      const n = new Vector3(...p.normal);
      const across = Math.max(Math.abs(n.x) ? Math.max(size.y, size.z) : Math.abs(n.y) ? Math.max(size.x, size.z) : Math.max(size.x, size.y), 1);
      const pc = this.linked ? paneCamera(p.normal, p.up, cam.target, mainHeight, w / h, far) : paneCamera(p.normal, p.up, centre, (across * 1.3 * Math.max(1, w / h)) / (w / h), w / h, far);
      r.setRenderTarget(null);
      r.setViewport(0, 0, w, h);
      r.setScissor(0, 0, w, h);
      r.setScissorTest(true);
      r.render(this.view.scene, pc);
      r.setScissorTest(false);
      const ctx = p.canvas.getContext("2d");
      // (WebGL's corner (0, 0) is the canvas's bottom left.)
      ctx?.clearRect(0, 0, pw, ph);
      ctx?.drawImage(gl, 0, gl.height - ph, pw, ph, 0, 0, pw, ph);
    }
    r.setViewport(0, 0, gl.clientWidth, gl.clientHeight);
    r.setRenderTarget(prevTarget);
  }
}
