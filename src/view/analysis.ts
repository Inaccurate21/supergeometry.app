// Surface analysis in the view: zebra stripes (reflected stripes show where
// faces meet smoothly - a kink in a stripe is a crease, a jump a gap), a
// curvature map (blue hollow, green flat, red domed), and the overhang check
// for 3D printing (red: a face that leans out further than a printer can
// build without support, printing upwards from the floor).

import { ShaderMaterial, UniformsLib, UniformsUtils, Vector3 } from "three";
import { Solid } from "../assembly/contact";
import type { Vec3 } from "../doc/types";

export type Analysis = "none" | "zebra" | "curvature" | "overhang" | "draft" | "thickness";

/**
 * Curvature at each vertex of a mesh (1/mm), from how the normals turn along
 * its edges: (nᵢ − nⱼ)·(pᵢ − pⱼ) / |pᵢ − pⱼ|², the strongest of them (a
 * cylinder or sphere of radius r: 1/r). Positive where the surface bulges
 * out, negative in a hollow.
 * Faces are meshed apart, so a sharp edge between two faces doesn't count.
 */
export function curvatureOf(positions: ArrayLike<number>, normals: ArrayLike<number>, indices: ArrayLike<number>): Float32Array {
  const n = positions.length / 3;
  const out = new Float32Array(n);
  const add = (i: number, j: number) => {
    const dx = positions[3 * i] - positions[3 * j];
    const dy = positions[3 * i + 1] - positions[3 * j + 1];
    const dz = positions[3 * i + 2] - positions[3 * j + 2];
    const len2 = dx * dx + dy * dy + dz * dz;
    if (len2 < 1e-12) return;
    const k = ((normals[3 * i] - normals[3 * j]) * dx + (normals[3 * i + 1] - normals[3 * j + 1]) * dy + (normals[3 * i + 2] - normals[3 * j + 2]) * dz) / len2;
    if (Math.abs(k) > Math.abs(out[i])) out[i] = k;
    if (Math.abs(k) > Math.abs(out[j])) out[j] = k;
  };
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = indices[t], b = indices[t + 1], c = indices[t + 2];
    add(a, b);
    add(b, c);
    add(c, a);
  }
  return out;
}

/**
 * How thick the body is at each vertex of its mesh (mm): straight in from the surface (against its normal) to the
 * far side. (Infinity, written as -1: nothing there - an open surface.) `limit`: no more rays than this many
 * vertices (a fine mesh is sampled, the rest given their nearest sampled neighbour's along the index order).
 */
export function thicknessOf(positions: ArrayLike<number>, normals: ArrayLike<number>, indices: ArrayLike<number>, limit = 60000): Float32Array {
  const P = positions instanceof Float32Array ? positions : Float32Array.from(positions);
  const I = indices instanceof Uint32Array ? indices : Uint32Array.from(indices);
  const solid = new Solid(P, I);
  const n = P.length / 3;
  const out = new Float32Array(n);
  const step = Math.max(1, Math.ceil(n / limit));
  let last = -1;
  for (let i = 0; i < n; i++) {
    if (i % step) {
      out[i] = last;
      continue;
    }
    const nx = normals[3 * i];
    const ny = normals[3 * i + 1];
    const nz = normals[3 * i + 2];
    const l = Math.hypot(nx, ny, nz) || 1;
    const d: Vec3 = [-nx / l, -ny / l, -nz / l];
    // (From a hair inside, so the face it starts on is not hit.)
    const p: Vec3 = [P[3 * i] + d[0] * 1e-4, P[3 * i + 1] + d[1] * 1e-4, P[3 * i + 2] + d[2] * 1e-4];
    const t = solid.firstHit(p, d, 1e-5);
    last = out[i] = Number.isFinite(t) ? t + 1e-4 : -1;
  }
  return out;
}

const vertex = /* glsl */ `
#include <clipping_planes_pars_vertex>
attribute float curv;
attribute float thick;
varying vec3 vNormalW;
varying vec3 vWorld;
varying float vCurv;
varying float vThick;
void main() {
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vCurv = curv;
  vThick = thick;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <clipping_planes_vertex>
}
`;

const fragment = /* glsl */ `
#include <clipping_planes_pars_fragment>
uniform int uKind;        // 0 zebra, 1 curvature, 2 overhang, 3 draft, 4 thickness
uniform vec3 uPull;       // draft: the way the mould opens
uniform float uDraft;     // draft: the sine of the least draft wanted
uniform float uThin;      // thickness: thinner than this is red
uniform float uThick;     // thickness: this thick and more is blue
uniform float uLean;      // overhang: the sine of the furthest lean from upright that prints without support
uniform float uBed;       // overhang: the height the model stands on (what lies on it needs no support)
uniform float uStripes;   // zebra: stripes round the view
uniform int uHorizontal;  // zebra: stripes across (1) or upright (0)
uniform float uScale;     // curvature: the curvature (1/mm) shown fully red / blue
uniform bool uOrtho;
uniform vec3 uViewDir;
varying vec3 vNormalW;
varying vec3 vWorld;
varying float vCurv;
varying float vThick;
const float PI = 3.14159265;
void main() {
  #include <clipping_planes_fragment>
  vec3 N = normalize(vNormalW);
  vec3 V = uOrtho ? normalize(uViewDir) : normalize(vWorld - cameraPosition);
  if (!gl_FrontFacing) N = -N;
  float light = 0.55 + 0.45 * max(dot(N, -V), 0.0);
  vec3 col;
  if (uKind == 0) {
    vec3 R = reflect(V, N);
    float u = uHorizontal == 1 ? asin(clamp(R.z, -1.0, 1.0)) / PI + 0.5 : atan(R.y, R.x) / (2.0 * PI) + 0.5;
    float s = fract(u * uStripes);
    // Soft-edged stripes (no shimmer where they're thin).
    float w = fwidth(u * uStripes);
    float band = smoothstep(0.5 - w, 0.5 + w, s) * (1.0 - smoothstep(1.0 - w, 1.0, s));
    col = mix(vec3(0.08), vec3(0.97), band) * (0.85 + 0.15 * light);
  } else if (uKind == 2) {
    // How far the face looks down: 0 for an upright wall, 1 for a ceiling. Past the limit it needs support - red;
    // within ten degrees of it, a warning yellow; what lies on the bed is held by the bed.
    float down = -N.z;
    float near = sin(max(asin(clamp(uLean, 0.0, 1.0)) - 0.1745, 0.0));
    vec3 fine = vec3(0.62, 0.66, 0.72);
    vec3 warn = vec3(0.98, 0.78, 0.22);
    vec3 bad = vec3(0.93, 0.22, 0.2);
    float onBed = step(vWorld.z, uBed + 0.05);
    float w = max(fwidth(down), 1e-4);
    col = mix(fine, warn, smoothstep(near - w, near + w, down));
    col = mix(col, bad, smoothstep(uLean - w, uLean + w, down));
    col = mix(col, fine, onBed * step(0.9, down));
    col *= light;
  } else if (uKind == 3) {
    // Draft: faces that lean towards the way the mould opens by enough are green (they come out of one half),
    // away from it by enough red (the other half); too near upright to come out cleanly, yellow.
    float s = dot(N, normalize(uPull));
    float w = max(fwidth(s), 1e-4);
    vec3 pos = vec3(0.25, 0.78, 0.35);
    vec3 neg = vec3(0.93, 0.22, 0.2);
    vec3 warn = vec3(0.98, 0.82, 0.2);
    col = mix(warn, pos, smoothstep(uDraft - w, uDraft + w, s));
    col = mix(col, neg, smoothstep(uDraft - w, uDraft + w, -s));
    col *= light;
  } else if (uKind == 4) {
    // Wall thickness: red thinner than the least, through yellow and green to blue at the comfortable thickness.
    if (vThick < 0.0) col = vec3(0.6) * light;
    else {
      float t = clamp((vThick - uThin) / max(uThick - uThin, 1e-4), 0.0, 1.0);
      vec3 c0 = vec3(0.93, 0.22, 0.2);
      vec3 c1 = vec3(0.98, 0.82, 0.2);
      vec3 c2 = vec3(0.25, 0.78, 0.35);
      vec3 c3 = vec3(0.15, 0.45, 0.95);
      col = vThick < uThin ? c0 : t < 0.5 ? mix(c1, c2, t * 2.0) : mix(c2, c3, t * 2.0 - 1.0);
      col *= light;
    }
  } else {
    float t = clamp(vCurv / uScale, -1.0, 1.0);
    vec3 flat_ = vec3(0.25, 0.78, 0.35);
    col = t >= 0.0 ? mix(flat_, vec3(0.92, 0.2, 0.15), t) : mix(flat_, vec3(0.15, 0.35, 0.95), -t);
    col *= light;
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

/** The material bodies wear while an analysis is on (it keeps the section's cut). */
export function analysisMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: UniformsUtils.merge([
      UniformsLib.common,
      {
        uKind: { value: 0 },
        uStripes: { value: 16 },
        uHorizontal: { value: 0 },
        uScale: { value: 0.1 },
        uLean: { value: Math.SQRT1_2 },
        uBed: { value: 0 },
        uPull: { value: new Vector3(0, 0, 1) },
        uDraft: { value: Math.sin(Math.PI / 180) },
        uThin: { value: 1 },
        uThick: { value: 3 },
        uOrtho: { value: false },
        uViewDir: { value: new Vector3(0, 0, -1) },
      },
    ]),
    vertexShader: vertex,
    fragmentShader: fragment,
    clipping: true,
  });
}
