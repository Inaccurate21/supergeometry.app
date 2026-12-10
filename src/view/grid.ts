import { DoubleSide, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from "three";
import type { PlaneDef } from "../doc/types";
import { planeY } from "../geom";
import { SCENE } from "../theme";
import { UNIT_MM, units } from "../units";

/**
 * Infinite-looking grid that adapts its spacing to the zoom level, or stays at a locked step. It lies on the ground,
 * or on the active sketch plane while sketching.
 *
 * Its smallest squares are what a sketch snaps to: 1, 5 or 10 (times a power of ten), the smallest of them at least
 * ten pixels wide. (They were powers of ten only, up to a hundred pixels wide, and the snap went to a
 * finer lattice nothing showed: a line's end "did not snap to the grid" - it had, to one that was not drawn.)
 */

/** The smallest of 1, 5, 10 (times a power of ten) that is at least `raw`. */
export function squareFor(raw: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  return (m <= 1 + 1e-9 ? 1 : m <= 5 ? 5 : 10) * p;
}

/**
 * Where the stronger lines are, `step` the squares' size in mm and `k` the mm of the unit counted in: every ten
 * squares (every two where they are five). In an inch project the squares are tenths of an inch and these every inch.
 */
export function midFor(step: number, k: number): number {
  const s = step / k;
  const decade = Math.pow(10, Math.round(Math.log10(s)));
  return (Math.abs(decade - s) < s * 1e-6 ? s * 10 : Math.pow(10, Math.ceil(Math.log10(s)))) * k;
}

export class AdaptiveGrid {
  readonly mesh: Mesh;
  /** Current minor step in mm (also used for grid snapping). */
  step = 1;
  locked = false;
  lockedStep = 1;
  /** Isometric (a sketch's, as set): lines upright and at 30° and 150°, a triangle's side apart, instead of squares. */
  iso = false;
  private plane: PlaneDef = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
  private material: ShaderMaterial;

  constructor() {
    this.material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms: {
        uStep: { value: 1 },
        uMid: { value: 10 },
        uFade: { value: 0 },
        uCenter: { value: [0, 0] },
        uRadius: { value: 100 },
        // Quad centre (u, v) on the plane and its size: turns quad coords into plane coords.
        uLocal: { value: [0, 0, 1] },
        uIso: { value: 0 },
      },
      vertexShader: /* glsl */ `
        uniform vec3 uLocal;
        varying vec2 vUv;
        void main() {
          vUv = uLocal.xy + position.xy * uLocal.z;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uStep;
        uniform float uMid;
        uniform float uFade;
        uniform vec2 uCenter;
        uniform float uRadius;
        uniform float uIso;
        varying vec2 vUv;
        float line1(float q, float h) {
          return 1.0 - min(abs(fract(q / h - 0.5) - 0.5) / fwidth(q / h), 1.0);
        }
        float lines(vec2 p, float s) {
          if (uIso > 0.5) {
            // Three families a triangle's height apart: upright, at 30 and at 150 degrees.
            float h = s * 0.8660254;
            return max(max(line1(p.x, h), line1(dot(p, vec2(-0.5, 0.8660254)), h)), line1(dot(p, vec2(0.5, 0.8660254)), h));
          }
          vec2 g = abs(fract(p / s - 0.5) - 0.5) / fwidth(p / s);
          return 1.0 - min(min(g.x, g.y), 1.0);
        }
        void main() {
          vec2 p = vUv;
          float minor = lines(p, uStep) * (1.0 - uFade);
          float mid = lines(p, uMid);
          float major = lines(p, uMid * 10.0);
          float a = max(max(minor * 0.2, mid * 0.38), major * 0.55);
          float d = length(p - uCenter) / uRadius;
          a *= 1.0 - smoothstep(0.55, 1.0, d);
          if (a < 0.01) discard;
          gl_FragColor = vec4(vec3(${SCENE.grid.toFixed(2)}), a);
        }`,
    });
    this.mesh = new Mesh(new PlaneGeometry(1, 1), this.material);
    this.mesh.renderOrder = -1;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.frustumCulled = false;
  }

  setPlane(p: PlaneDef): void {
    this.plane = p;
  }

  /** Recompute spacing and placement for the current view. */
  update(worldPerPixel: number, target: Vector3, distance: number, eye?: Vector3): void {
    let fade = 0;
    if (this.locked) {
      this.step = this.lockedStep;
    } else {
      // The smallest squares at least 10 px wide; a little fainter while they are that small.
      // (In the project's unit: an inch project's squares were 1, 5 or 10 mm, and a sketch drawn on them came out
      // 0.197 or 0.394 in.)
      const k = UNIT_MM[units()];
      this.step = squareFor((worldPerPixel * 10) / k) * k;
      fade = Math.max(0, Math.min(0.5, ((18 - this.step / worldPerPixel) / 8) * 0.5));
    }
    // The stronger lines: every ten of them (every 10 where the squares are 5).
    // (A locked size: counted in the project's unit when it is a round size in it, else in mm as it was. An inch
    // project's grid locked at its 0.1 in squares had its stronger lines every 10 mm, between the squares' lines.)
    const k = UNIT_MM[units()];
    const s = this.step / k;
    const lead = s / Math.pow(10, Math.floor(Math.log10(s) + 1e-9));
    const mid = midFor(this.step, !this.locked || Math.abs(lead - 1) < 1e-6 || Math.abs(lead - 5) < 1e-6 ? k : 1);
    const n = new Vector3(...this.plane.normal);
    const x = new Vector3(...this.plane.xDir);
    const y = new Vector3(...planeY(this.plane));
    const o = new Vector3(...this.plane.origin);
    // Centre the quad under the camera target (projected on the plane).
    const rel = target.clone().sub(o);
    const cu = rel.dot(x);
    const cv = rel.dot(y);
    // Big enough to reach the horizon from where the camera is (it can sit far
    // above the plane while its target is close, after zooming towards a point).
    const height = eye ? Math.abs(eye.clone().sub(o).dot(n)) : 0;
    const size = Math.max(distance * 6, height * 12, this.step * 400);
    // The quad spans local coords [cu ± size/2]; vUv carries plane coordinates.
    const m = new Matrix4().makeBasis(x, y, n).setPosition(o);
    const local = new Matrix4().makeScale(size, size, 1).setPosition(cu, cv, 0);
    this.mesh.matrix.copy(m.multiply(local));
    this.mesh.matrixWorldNeedsUpdate = true;
    this.material.uniforms.uStep.value = this.step;
    this.material.uniforms.uMid.value = mid;
    this.material.uniforms.uFade.value = fade;
    this.material.uniforms.uCenter.value = [cu, cv];
    this.material.uniforms.uRadius.value = size / 2;
    this.material.uniforms.uLocal.value = [cu, cv, size];
    this.material.uniforms.uIso.value = this.iso ? 1 : 0;
  }
}
