// How the air is shown moving: soft smoke, streaks with a tail or plain specks drifting with it, and the lines it follows
// as smooth ribbons with light running along them. The specks are moved here (two looks at the flow a step, so they
// turn with it); all the rest - puffs, tails, pulses, smooth edges - the graphics card draws, so a phone keeps up too.

import { BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, FloatType, LinearFilter, Mesh, NearestFilter, Points, RedFormat, RepeatWrapping, RGBAFormat, ShaderMaterial, Vector2, type WebGLRenderer } from "three";
import type { Vec3 } from "../analysis/airflow";
import type { FlowField } from "../analysis/airflowWorker";
import { heat } from "../analysis/fea";

export type AirStyle = "smoke" | "streaks" | "specks";

/** The air's speed (× the reference) anywhere in the fields, the first that has air there; made to be asked very often. */
export class AirSampler {
  private readonly f: { nx: number; ny: number; nz: number; u: Float32Array; solid: Uint8Array; m: number[]; o: Vec3; ih: number }[];
  /** The last speed found, along the world's axes. */
  readonly v = new Float64Array(3);
  constructor(fields: FlowField[]) {
    this.f = fields.map((q) => ({ nx: q.dims[0], ny: q.dims[1], nz: q.dims[2], u: q.u as Float32Array, solid: q.solid, m: q.grid.frame.flat(), o: q.grid.origin, ih: 1 / q.grid.h }));
  }
  /** Into `v`; false in a solid or outside. */
  at(px: number, py: number, pz: number): boolean {
    for (const { nx, ny, nz, u, solid, m, o, ih } of this.f) {
      const dx = (px - o[0]) * ih, dy = (py - o[1]) * ih, dz = (pz - o[2]) * ih;
      const gx = m[0] * dx + m[1] * dy + m[2] * dz, gy = m[3] * dx + m[4] * dy + m[5] * dz, gz = m[6] * dx + m[7] * dy + m[8] * dz;
      if (!(gx >= 0 && gy >= 0 && gz >= 0 && gx < nx && gy < ny && gz < nz)) continue;
      if (solid[(gx | 0) + nx * ((gy | 0) + ny * (gz | 0))]) continue;
      const x = Math.min(nx - 1.001, Math.max(0, gx - 0.5)), y = Math.min(ny - 1.001, Math.max(0, gy - 0.5)), z = Math.min(nz - 1.001, Math.max(0, gz - 0.5));
      const x0 = x | 0, y0 = y | 0, z0 = z | 0, tx = x - x0, ty = y - y0, tz = z - z0;
      let a = 0, b = 0, c = 0;
      for (let k = 0; k < 8; k++) {
        const w = (k & 1 ? tx : 1 - tx) * (k & 2 ? ty : 1 - ty) * (k & 4 ? tz : 1 - tz);
        const i = 3 * (x0 + (k & 1) + nx * (y0 + ((k >> 1) & 1) + ny * (z0 + (k >> 2))));
        a += w * u[i];
        b += w * u[i + 1];
        c += w * u[i + 2];
      }
      this.v[0] = m[0] * a + m[3] * b + m[6] * c;
      this.v[1] = m[1] * a + m[4] * b + m[7] * c;
      this.v[2] = m[2] * a + m[5] * b + m[8] * c;
      return true;
    }
    return false;
  }
}

/** The heat colours in many small steps, ready to be looked up. */
const HEAT = Float32Array.from({ length: 257 * 3 }, () => 0);
for (let i = 0; i <= 256; i++) HEAT.set(heat(i / 256), i * 3);

/** A cloudy pattern that goes on past its edges: what makes a puff look like smoke and not like a ball. */
function cloud(): DataTexture {
  const n = 64;
  const out = new Uint8Array(n * n);
  // (Its own simple random numbers: the same pattern each time.)
  let s = 12345;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff), s / 0x7fffffff);
  const sum = new Float32Array(n * n);
  for (const [cells, much] of [[4, 0.5], [8, 0.3], [16, 0.2]]) {
    const g = Array.from({ length: cells * cells }, rnd);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = (x / n) * cells, v = (y / n) * cells, i = Math.floor(u), j = Math.floor(v);
        const e = (t: number) => t * t * (3 - 2 * t);
        const a = e(u - i), b = e(v - j), at = (p: number, q: number) => g[(p % cells) + cells * (q % cells)];
        sum[y * n + x] += much * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
      }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, (sum[i] - 0.25) * 2 * 255));
  const t = new DataTexture(out, n, n, RedFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

const size = new Vector2();

export interface AirPartsInput {
  fields: FlowField[];
  style: AirStyle;
  /** How many of them, × the usual. */
  much: number;
  /** Where one is let go: written into `p`; the age it starts with (0 to 1) given back. */
  start(p: Float64Array): number;
  /** mm the reference speed covers in a second of the time shown. */
  rate: number;
  /** The seconds one lives. */
  life: number;
  /** The speed (× the reference) drawn red. */
  top: number;
  /** The biggest side of the part or the tunnel (mm): the puffs' size goes by it. */
  span: number;
  /** How far the air is followed past it (mm; 0: not): puffs seen from that far have to be bigger. */
  past: number;
  /** Its usual number of specks. */
  count: number;
  /** One colour for all (none: by the air's speed). */
  colour?: Color;
}

/** A tail's points, the head's among them. */
const TAIL = 18;

/** The specks, puffs or streaks that drift with the air: `object` in the scene, `move` each frame. */
export class AirParts {
  readonly object: Points | Mesh;
  private readonly air: AirSampler;
  private readonly n: number;
  private readonly at: Float64Array;
  private readonly age: Float32Array;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly how: Float32Array;
  private readonly p = new Float64Array(3);
  private readonly tex: DataTexture | null = null;
  private readonly tails: Float32Array = new Float32Array(0);
  private since = 0;
  private readonly every: number;

  constructor(private readonly o: AirPartsInput) {
    this.air = new AirSampler(o.fields);
    const streaks = o.style === "streaks";
    const n = (this.n = Math.min(4096, Math.max(1, Math.round(o.count * o.much * (streaks ? 0.4 : o.style === "smoke" ? 1.5 : 1)))));
    this.at = new Float64Array(n * 3);
    this.age = new Float32Array(n);
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.how = new Float32Array(n * 2);
    // (A tail as long as the reference speed covers of an eighth of the span.)
    this.every = (0.125 * o.span) / o.rate / (TAIL - 1);
    for (let i = 0; i < n; i++) {
      this.let(i, true);
      this.age[i] = Math.random();
      this.how[2 * i + 1] = Math.random();
    }
    const g = new BufferGeometry();
    // (Not from the specks, that are on their way: never taken for out of sight.)
    if (streaks) {
      this.tails = new Float32Array(n * TAIL * 4);
      this.tex = new DataTexture(this.tails, TAIL, n, RGBAFormat, FloatType);
      this.tex.minFilter = this.tex.magFilter = NearestFilter;
      const which = new Float32Array(n * TAIL * 2 * 3);
      const ix = new Uint32Array(n * (TAIL - 1) * 6);
      for (let i = 0, k = 0, q = 0; i < n; i++)
        for (let t = 0; t < TAIL; t++)
          for (const side of [-1, 1]) {
            if (side < 0 && t + 1 < TAIL) (ix.set([k, k + 1, k + 2, k + 2, k + 1, k + 3], q), (q += 6));
            which.set([t, i, side], 3 * k++);
          }
      g.setAttribute("which", new BufferAttribute(which, 3));
      g.setIndex(new BufferAttribute(ix, 1));
      this.object = new Mesh(g, streakMaterial(this.tex, o));
    } else {
      this.object = new Points(g, puffMaterial(o));
    }
    // (The streaks keep them too: where each head is, for whoever asks.)
    g.setAttribute("position", new BufferAttribute(this.pos, 3));
    if (!streaks) {
      g.setAttribute("color", new BufferAttribute(this.col, 3));
      g.setAttribute("how", new BufferAttribute(this.how, 2));
    }
    this.object.frustumCulled = false;
    this.object.name = "airflow-smoke";
    this.object.renderOrder = 7;
    this.object.onBeforeRender = (r) => {
      (r as WebGLRenderer).getDrawingBufferSize(size);
      const u = (this.object.material as ShaderMaterial).uniforms;
      u.screen.value.copy(size);
      u.dpr.value = (r as WebGLRenderer).getPixelRatio();
    };
    // On its way already when first seen: not all of it bursting out of the inlet at once.
    const warm = 100;
    for (let k = 0; k < warm; k++) this.step(o.life / warm);
    this.show(0);
  }

  /** One let go (again). */
  private let(i: number, first = false): void {
    const age = this.o.start(this.p);
    this.at.set(this.p, 3 * i);
    this.age[i] = first ? 0 : age;
    if (this.tex)
      for (let t = 0; t < TAIL; t++) for (let k = 0; k < 3; k++) this.tails[4 * (i * TAIL + t) + k] = this.p[k];
  }

  /** All of them moved by `sec`, in steps of half the way at the speed found half way (a curve is not cut across). */
  private step(sec: number): void {
    const { rate, life, top } = this.o;
    const { at, age, air, col } = this;
    const v = air.v, dt = rate * sec;
    const own = this.o.colour;
    for (let i = 0; i < this.n; i++) {
      const x = at[3 * i], y = at[3 * i + 1], z = at[3 * i + 2];
      age[i] += sec / life;
      let ok = age[i] <= 1 && air.at(x, y, z);
      if (ok) {
        const a = v[0], b = v[1], c = v[2];
        const m = Math.sqrt(a * a + b * b + c * c);
        ok = m > 1e-3;
        // (Half way in a wall: the speed at the start will do.)
        if (ok && !air.at(x + (a * dt) / 2, y + (b * dt) / 2, z + (c * dt) / 2)) ((v[0] = a), (v[1] = b), (v[2] = c));
        if (ok) {
          at[3 * i] = x + v[0] * dt;
          at[3 * i + 1] = y + v[1] * dt;
          at[3 * i + 2] = z + v[2] * dt;
          const t = Math.min(1, m / top);
          const h = 3 * Math.round(t * 256);
          // (Never a whole 1: the whole part tells something else, see show.)
          if (this.tex) this.tails[4 * i * TAIL + 3] = Math.min(0.999, t);
          if (own) ((col[3 * i] = own.r), (col[3 * i + 1] = own.g), (col[3 * i + 2] = own.b));
          else ((col[3 * i] = HEAT[h]), (col[3 * i + 1] = HEAT[h + 1]), (col[3 * i + 2] = HEAT[h + 2]));
        }
      }
      if (!ok) this.let(i);
    }
  }

  /** On by `sec` seconds of the time shown. */
  move(sec: number): void {
    // (After a slow frame in short steps: a long one would leap over the bends.)
    const parts = Math.min(6, Math.max(1, Math.ceil(sec / 0.035)));
    for (let k = 0; k < parts; k++) this.step(sec / parts);
    this.show(sec);
  }

  private show(sec: number): void {
    const g = this.object.geometry;
    this.pos.set(this.at);
    (g.getAttribute("position") as BufferAttribute).needsUpdate = true;
    if (!this.tex) {
      for (let i = 0; i < this.n; i++) this.how[2 * i] = this.age[i];
      (g.getAttribute("color") as BufferAttribute).needsUpdate = true;
      (g.getAttribute("how") as BufferAttribute).needsUpdate = true;
      return;
    }
    // The tails: the head where it is now, the rest where it was, one more point every so often. (With each point: the
    // speed there and, in its whole part, how much of it is seen - let in and out softly.)
    const w = 4 * TAIL, T = this.tails;
    this.since += sec;
    const push = Math.min(TAIL - 1, Math.floor(this.since / this.every));
    this.since -= push * this.every;
    if (this.since > this.every) this.since = 0;
    for (let i = 0; i < this.n; i++) {
      const o = i * w;
      const speed = T[o + 3] % 1;
      for (let k = 0; k < push; k++) T.copyWithin(o + 4, o, o + w - 4);
      T[o] = this.at[3 * i];
      T[o + 1] = this.at[3 * i + 1];
      T[o + 2] = this.at[3 * i + 2];
      const a = this.age[i], seen = Math.min(1, a / 0.05, (1 - a) / 0.2);
      T[o + 3] = Math.max(0, Math.round(seen * 200)) + Math.min(0.999, speed);
    }
    this.tex.needsUpdate = true;
    (this.object.material as ShaderMaterial).uniforms.since.value = this.since / this.every;
  }

  dispose(): void {
    this.object.geometry.dispose();
    const m = this.object.material as ShaderMaterial;
    this.tex?.dispose();
    m.uniforms.cloud?.value?.dispose();
    m.dispose();
  }
}

/** Puffs (or specks): one point each, drawn as a soft cloud that grows and thins out with age. */
function puffMaterial(o: AirPartsInput): ShaderMaterial {
  const soft = o.style === "smoke";
  return new ShaderMaterial({
    name: "airflow-puffs",
    transparent: true,
    depthWrite: false,
    defines: soft ? { SOFT: "" } : {},
    uniforms: {
      screen: { value: new Vector2(1, 1) },
      dpr: { value: 1 },
      // mm: a puff's radius when let go.
      r0: { value: Math.max(o.span / 105, o.past / 170) },
      // (More of them: each fainter, or the smoke would turn into a wall.)
      dense: { value: 0.3 / Math.max(1, Math.sqrt(o.much)) },
      cloud: { value: soft ? cloud() : null },
    },
    vertexShader: /* glsl */ `
      attribute vec3 color; attribute vec2 how;
      uniform vec2 screen; uniform float dpr, r0;
      varying vec3 vC; varying float vA; varying vec2 vTurn; varying float vSeed;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        float age = clamp(how.x, 0.0, 1.0);
        vC = color; vSeed = how.y;
        vA = smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.6, 1.0, age));
        float turn = how.y * 6.2832 + age * (how.y - 0.5) * 5.0;
        vTurn = vec2(cos(turn), sin(turn));
        #ifdef SOFT
          float grown = 1.0 + 2.2 * sqrt(age);
          float px = r0 * grown * projectionMatrix[1][1] * screen.y / gl_Position.w;
          gl_PointSize = clamp(px, 3.0 * dpr, 90.0 * dpr);
          vA /= pow(grown, 0.8);
        #else
          gl_PointSize = 5.0 * dpr;
        #endif
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D cloud; uniform float dense, dpr;
      varying vec3 vC; varying float vA; varying vec2 vTurn; varying float vSeed;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r = length(q);
        if (r > 1.0) discard;
        #ifdef SOFT
          vec2 t = mat2(vTurn.x, vTurn.y, -vTurn.y, vTurn.x) * q;
          float n = texture2D(cloud, t * 0.33 + vec2(vSeed * 7.31, vSeed * 3.17)).r;
          float a = dense * vA * smoothstep(1.0, 0.0, r) * mix(0.35, 1.45, n);
          // (Lit from above a little: a puff has a bright and a dim side.)
          float lit = 0.88 + 0.2 * (-q.y * 0.6 - q.x * 0.3) * (1.0 - r * 0.5);
          gl_FragColor = vec4(vC * lit, a);
        #else
          gl_FragColor = vec4(vC, 0.95 * vA * smoothstep(1.0, 0.65, r));
        #endif
        #include <colorspace_fragment>
      }`,
  });
}

const RIBBON = /* glsl */ `
  uniform vec2 screen; uniform float dpr, across;
  // Seen from far, thinner: as wide as so many mm there, between a hair and the whole (or the lines hide the part).
  float slim(vec4 a) { return clamp(across * projectionMatrix[1][1] * screen.y * 0.5 / a.w / (4.0 * dpr), 0.4, 1.0); }
  // The point put aside from the line's own way on the screen, by so many pixels.
  vec4 aside(vec4 a, vec4 before, vec4 after, float side, float px) {
    vec2 d = (after.xy / max(after.w, 1e-6) - before.xy / max(before.w, 1e-6)) * screen;
    float l = length(d);
    d = l > 1e-4 ? d / l : vec2(1.0, 0.0);
    a.xy += vec2(-d.y, d.x) * side * px / screen * a.w;
    return a;
  }`;

/** Streaks: each speck with a tail where it has just been, thinning out to nothing. */
function streakMaterial(tex: DataTexture, o: AirPartsInput): ShaderMaterial {
  return new ShaderMaterial({
    name: "airflow-streaks",
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { screen: { value: new Vector2(1, 1) }, dpr: { value: 1 }, across: { value: Math.max(o.span, o.past) / 110 }, tails: { value: tex }, since: { value: 0 }, own: { value: o.colour ?? new Color() }, plain: { value: o.colour ? 1 : 0 }, heat: { value: heatTexture() } },
    vertexShader: /* glsl */ `
      attribute vec3 which;
      uniform sampler2D tails, heat; uniform float since, plain; uniform vec3 own;
      varying vec3 vC; varying float vA, vS, vPx;
      ${RIBBON}
      vec4 tail(int k) { return texelFetch(tails, ivec2(clamp(k, 0, ${TAIL - 1}), int(which.y)), 0); }
      void main() {
        int k = int(which.x);
        vec4 a = tail(k), head = tail(0);
        mat4 M = projectionMatrix * modelViewMatrix;
        // How far back along the tail, smooth from one push of its points to the next.
        float back = k == 0 ? 0.0 : clamp((which.x - 1.0 + since) / ${(TAIL - 2).toFixed(1)}, 0.0, 1.0);
        float keep = 1.0 - back;
        vA = floor(head.w) / 200.0 * keep * keep;
        vC = mix(texture2D(heat, vec2(fract(a.w), 0.5)).rgb, own, plain);
        vC = mix(vC, vec3(1.0), 0.25 * pow(keep, 6.0));
        vS = which.z;
        // (The head rounded off: the first point a hair wide, the next as wide as it gets.)
        vPx = (k == 0 ? 0.3 : 1.0 + 2.8 * keep) * dpr;
        vPx *= slim(M * vec4(a.xyz, 1.0));
        gl_Position = aside(M * vec4(a.xyz, 1.0), M * vec4(tail(k + 1).xyz, 1.0), M * vec4(tail(k - 1).xyz, 1.0), which.z, vPx + dpr);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vA, vS, vPx;
      void main() {
        float e = abs(vS);
        gl_FragColor = vec4(vC, vA * smoothstep(1.0, 0.45, e));
        #include <colorspace_fragment>
      }`,
  });
}

let heatTex: DataTexture | null = null;
function heatTexture(): DataTexture {
  if (heatTex) return heatTex;
  const a = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) a.set([HEAT[3 * i] * 255, HEAT[3 * i + 1] * 255, HEAT[3 * i + 2] * 255, 255], 4 * i);
  heatTex = new DataTexture(a, 256, 1, RGBAFormat);
  heatTex.minFilter = heatTex.magFilter = LinearFilter;
  heatTex.needsUpdate = true;
  return heatTex;
}

/** The lines the air follows, as ribbons: per line its points, colours and the time the air takes to each (mm at the reference speed). */
export function airRibbons(lines: { pts: Vec3[]; col: Vec3[]; time: number[] }[], gap: number, span: number): Mesh {
  const n = lines.reduce((s, l) => s + l.pts.length, 0);
  const pos = new Float32Array(n * 6), before = new Float32Array(n * 6), after = new Float32Array(n * 6), col = new Float32Array(n * 6);
  const more = new Float32Array(n * 4);
  const ix: number[] = [];
  let v = 0;
  for (const { pts, col: c, time } of lines)
    for (let k = 0; k < pts.length; k++) {
      if (k + 1 < pts.length) ix.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
      for (const side of [-1, 1]) {
        pos.set(pts[k], 3 * v);
        before.set(pts[Math.max(0, k - 1)], 3 * v);
        after.set(pts[Math.min(pts.length - 1, k + 1)], 3 * v);
        col.set(c[k], 3 * v);
        more.set([side, time[k]], 2 * v++);
      }
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("before", new BufferAttribute(before, 3));
  g.setAttribute("after", new BufferAttribute(after, 3));
  g.setAttribute("color", new BufferAttribute(col, 3));
  g.setAttribute("more", new BufferAttribute(more, 2));
  g.setIndex(ix);
  const mat = new ShaderMaterial({
    name: "airflow-ribbons",
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    // `t`: how far the light has run (mm at the reference speed); below 0 the lines stand still, all lit alike.
    uniforms: { screen: { value: new Vector2(1, 1) }, dpr: { value: 1 }, across: { value: span / 110 }, t: { value: -1 }, gap: { value: gap } },
    vertexShader: /* glsl */ `
      attribute vec3 before, after, color; attribute vec2 more;
      uniform float t, gap;
      varying vec3 vC; varying float vS, vT;
      ${RIBBON}
      void main() {
        mat4 M = projectionMatrix * modelViewMatrix;
        vC = color; vS = more.x; vT = more.y;
        vec4 at = M * vec4(position, 1.0);
        gl_Position = aside(at, M * vec4(before, 1.0), M * vec4(after, 1.0), more.x, 4.0 * dpr * slim(at));
      }`,
    fragmentShader: /* glsl */ `
      uniform float t, gap;
      varying vec3 vC; varying float vS, vT;
      void main() {
        float e = abs(vS), a, wide = 0.38;
        vec3 c = vC;
        if (t < 0.0) a = 0.85;
        else {
          // How far behind the front of the last pulse that went by: a comet, sharp in front, a long tail after it.
          float d = fract((t - vT) / gap);
          float glow = exp(-5.0 * d) * smoothstep(0.0, 0.035, d);
          a = 0.22 + 0.78 * glow;
          wide = 0.26 + 0.5 * glow;
          c = mix(vC, vec3(1.0), 0.45 * glow * glow);
        }
        float edge = smoothstep(wide + 0.22, wide - 0.05, e);
        if (edge * a < 0.004) discard;
        gl_FragColor = vec4(c, a * edge);
        #include <colorspace_fragment>
      }`,
  });
  const m = new Mesh(g, mat);
  m.name = "airflow-lines";
  m.renderOrder = 6;
  m.onBeforeRender = (r) => {
    (r as WebGLRenderer).getDrawingBufferSize(size);
    mat.uniforms.screen.value.copy(size);
    mat.uniforms.dpr.value = (r as WebGLRenderer).getPixelRatio();
  };
  return m;
}
