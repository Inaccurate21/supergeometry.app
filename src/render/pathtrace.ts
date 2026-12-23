// Ray tracing (Render › Ray tracing): each pixel's light found by following rays from the camera into the scene and
// on, bounce after bounce - reflections of the model in itself, light through glass bent as it goes in and out,
// shadows and the light that reaches into corners as they are, not as a picture drawn with shadow maps. Many
// samples a pixel, averaged: the picture clears up as it goes.
//
// Pure: triangles and numbers in, light out - run in workers (ptWorker.ts), tested in Node.

export type RGB = [number, number, number];

/** A material as the tracer sees it: colours in linear light (0-1). */
export interface PTMat {
  color: RGB;
  metal: number;
  rough: number;
  /** 0: opaque, 1: clear glass. */
  trans: number;
  /** Light it gives itself (a multiple of its colour). */
  glow: number;
  /** A clear varnish on top (0-1): a little sharp reflection over the colour. */
  coat: number;
  /** A face's own look laid over its body (a colour, a decal): casts no shadow of its own. */
  overlay?: boolean;
  /** Its picture (index into the scene's `texs`), by the triangles' `uvs`: its colour times `color`; where the
   *  picture is clear, rays go on through to the body under it. */
  tex?: number;
}

/** A picture for a material: RGBA bytes, rows from the top (the picture's top is v = 1). */
export interface PTTex {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

export interface PTScene {
  /** 9 numbers a triangle: three corners. */
  tris: Float32Array;
  /** Each triangle's material (index into `mats`). */
  triMat: Uint16Array;
  mats: PTMat[];
  /** The floor (z), or null: none. On it only shadows show (the backdrop seen through). */
  floorZ: number | null;
  /** How dark a full shadow on the floor is (0-1). */
  shadow: number;
  /** Seen behind the model (linear), or null: transparent. */
  backdrop: RGB | null;
  /** The light all round (what rays leaving the scene meet): the sky above, the ground below. */
  skyTop: RGB;
  skyBottom: RGB;
  /** The sun: its way (towards it, unit), its colour × power, how wide its disc is (radians). */
  sunDir: RGB;
  sun: RGB;
  sunSpread: number;
  /** Bounces at most. */
  depth: number;
  /** Pictures, and 6 numbers a triangle (u, v at each corner; read only for triangles whose material has one). */
  texs?: PTTex[];
  uvs?: Float32Array;
}

/** Linear light of each byte value (sRGB), worked out once. */
const SRGB_LIN = Float32Array.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
});

/** A material's picture where the ray met the triangle (u, v: the hit's barycentric weights): linear RGB and alpha. */
function texel(s: PTScene, m: PTMat, tri: number, u: number, v: number): [number, number, number, number] | null {
  const t = m.tex === undefined ? undefined : s.texs?.[m.tex];
  const uv = s.uvs;
  if (!t || !uv) return null;
  const q = tri * 6;
  const w0 = 1 - u - v;
  const tu = w0 * uv[q] + u * uv[q + 2] + v * uv[q + 4];
  const tv = w0 * uv[q + 1] + u * uv[q + 3] + v * uv[q + 5];
  // (Past its edge: clear, as the view's decals are.)
  if (tu < 0 || tu > 1 || tv < 0 || tv > 1) return [0, 0, 0, 0];
  const x = Math.min(t.w - 1, Math.floor(tu * t.w));
  const y = Math.min(t.h - 1, Math.floor((1 - tv) * t.h));
  const i = (y * t.w + x) * 4;
  return [SRGB_LIN[t.data[i]], SRGB_LIN[t.data[i + 1]], SRGB_LIN[t.data[i + 2]], t.data[i + 3] / 255];
}

export interface BVH {
  /** 6 numbers a node: min xyz, max xyz. */
  box: Float32Array;
  /** 4 a node: left, right, first triangle, count (count > 0: a leaf). */
  meta: Int32Array;
  /** Triangles in the leaves' order. */
  order: Uint32Array;
}

/** A bounding volume hierarchy over the triangles (split at the middle of the widest spread of their centres). */
export function buildBVH(tris: Float32Array): BVH {
  const n = tris.length / 9;
  const order = new Uint32Array(n);
  const cx = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    order[i] = i;
    for (let k = 0; k < 3; k++) cx[i * 3 + k] = (tris[i * 9 + k] + tris[i * 9 + 3 + k] + tris[i * 9 + 6 + k]) / 3;
  }
  const boxes: number[] = [];
  const meta: number[] = [];
  const node = (start: number, count: number): number => {
    const id = meta.length / 4;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    let c0x = Infinity, c0y = Infinity, c0z = Infinity, c1x = -Infinity, c1y = -Infinity, c1z = -Infinity;
    for (let i = start; i < start + count; i++) {
      const t = order[i] * 9;
      for (let c = 0; c < 9; c += 3) {
        const x = tris[t + c], y = tris[t + c + 1], z = tris[t + c + 2];
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (z < z0) z0 = z;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
        if (z > z1) z1 = z;
      }
      const q = order[i] * 3;
      if (cx[q] < c0x) c0x = cx[q];
      if (cx[q + 1] < c0y) c0y = cx[q + 1];
      if (cx[q + 2] < c0z) c0z = cx[q + 2];
      if (cx[q] > c1x) c1x = cx[q];
      if (cx[q + 1] > c1y) c1y = cx[q + 1];
      if (cx[q + 2] > c1z) c1z = cx[q + 2];
    }
    boxes.push(x0, y0, z0, x1, y1, z1);
    meta.push(-1, -1, start, count);
    const ex = [c1x - c0x, c1y - c0y, c1z - c0z];
    const axis = ex[0] >= ex[1] && ex[0] >= ex[2] ? 0 : ex[1] >= ex[2] ? 1 : 2;
    if (count <= 4 || ex[axis] < 1e-12) return id;
    const mid = [c0x, c0y, c0z][axis] + ex[axis] / 2;
    // (Partition in place: the triangles whose centre is below the middle first.)
    let a = start;
    let b = start + count - 1;
    while (a <= b) {
      if (cx[order[a] * 3 + axis] < mid) a++;
      else {
        const t = order[a];
        order[a] = order[b];
        order[b] = t;
        b--;
      }
    }
    let left = a - start;
    if (left === 0 || left === count) left = count >> 1;
    const l = node(start, left);
    const r = node(start + left, count - left);
    meta[id * 4] = l;
    meta[id * 4 + 1] = r;
    meta[id * 4 + 3] = 0;
    return id;
  };
  if (n) node(0, n);
  return { box: new Float32Array(boxes), meta: new Int32Array(meta), order };
}

export interface Hit {
  t: number;
  tri: number;
  u: number;
  v: number;
}

const stack = new Int32Array(128);

/** The nearest triangle the ray meets before `tmax` (the ray's direction need not be unit; t is in its lengths). */
export function intersect(bvh: BVH, tris: Float32Array, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, tmax: number, any = false): Hit | null {
  if (!bvh.meta.length) return null;
  const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
  let best = tmax;
  let hitTri = -1, hu = 0, hv = 0;
  let sp = 0;
  stack[sp++] = 0;
  const B = bvh.box, M = bvh.meta, O = bvh.order;
  while (sp) {
    const nd = stack[--sp];
    const b = nd * 6;
    let t0 = ((ix >= 0 ? B[b] : B[b + 3]) - ox) * ix;
    let t1 = ((ix >= 0 ? B[b + 3] : B[b]) - ox) * ix;
    const ty0 = ((iy >= 0 ? B[b + 1] : B[b + 4]) - oy) * iy;
    const ty1 = ((iy >= 0 ? B[b + 4] : B[b + 1]) - oy) * iy;
    if (ty0 > t0) t0 = ty0;
    if (ty1 < t1) t1 = ty1;
    const tz0 = ((iz >= 0 ? B[b + 2] : B[b + 5]) - oz) * iz;
    const tz1 = ((iz >= 0 ? B[b + 5] : B[b + 2]) - oz) * iz;
    if (tz0 > t0) t0 = tz0;
    if (tz1 < t1) t1 = tz1;
    if (t0 > t1 || t1 < 0 || t0 > best) continue;
    const m = nd * 4;
    const count = M[m + 3];
    if (count > 0) {
      for (let i = M[m + 2], e = M[m + 2] + count; i < e; i++) {
        const tri = O[i];
        const p = tri * 9;
        const ax = tris[p], ay = tris[p + 1], az = tris[p + 2];
        const e1x = tris[p + 3] - ax, e1y = tris[p + 4] - ay, e1z = tris[p + 5] - az;
        const e2x = tris[p + 6] - ax, e2y = tris[p + 7] - ay, e2z = tris[p + 8] - az;
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-14 && det < 1e-14) continue;
        const inv = 1 / det;
        const sx = ox - ax, sy = oy - ay, sz = oz - az;
        const u = (sx * px + sy * py + sz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
        const v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < 0 || u + v > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (t > 1e-7 && t < best) {
          best = t;
          hitTri = tri;
          hu = u;
          hv = v;
          if (any) return { t, tri, u, v };
        }
      }
    } else {
      stack[sp++] = M[m];
      stack[sp++] = M[m + 1];
    }
  }
  return hitTri < 0 ? null : { t: best, tri: hitTri, u: hu, v: hv };
}

/** A small fast random generator (mulberry32): the same seed, the same numbers. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type V = [number, number, number];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** Two ways square to n (and to each other). */
function frame(n: V): [V, V] {
  const a: V = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
  const t = norm([a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]]);
  const b: V = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
  return [t, b];
}
/** A way off the surface, more of them near its normal (cosine-weighted). */
function cosineDir(n: V, r: () => number): V {
  const [t, b] = frame(n);
  const r1 = r(), r2 = r();
  const s = Math.sqrt(r1), phi = 2 * Math.PI * r2;
  const x = s * Math.cos(phi), y = s * Math.sin(phi), z = Math.sqrt(Math.max(0, 1 - r1));
  return [t[0] * x + b[0] * y + n[0] * z, t[1] * x + b[1] * y + n[1] * z, t[2] * x + b[2] * y + n[2] * z];
}
/** A way within a cone round `d` (half-angle `a`). */
function inCone(d: V, a: number, r: () => number): V {
  if (a <= 0) return d;
  const [t, b] = frame(d);
  const cosA = Math.cos(a);
  const z = 1 - r() * (1 - cosA);
  const s = Math.sqrt(Math.max(0, 1 - z * z)), phi = 2 * Math.PI * r();
  return norm([t[0] * s * Math.cos(phi) + b[0] * s * Math.sin(phi) + d[0] * z, t[1] * s * Math.cos(phi) + b[1] * s * Math.sin(phi) + d[1] * z, t[2] * s * Math.cos(phi) + b[2] * s * Math.sin(phi) + d[2] * z]);
}
const reflect = (d: V, n: V): V => {
  const k = 2 * dot(d, n);
  return [d[0] - k * n[0], d[1] - k * n[1], d[2] - k * n[2]];
};
/** Reflection of glass or varnish at this angle (Schlick). */
const fresnel = (cos: number, f0: number) => f0 + (1 - f0) * Math.pow(1 - Math.max(0, Math.min(1, cos)), 5);

/** The light all round in a way (no sun: that one comes by itself, toward each surface). */
export function skyLight(s: PTScene, d: V): RGB {
  const k = Math.max(0, Math.min(1, (d[2] + 1) / 2));
  return [s.skyBottom[0] + (s.skyTop[0] - s.skyBottom[0]) * k, s.skyBottom[1] + (s.skyTop[1] - s.skyBottom[1]) * k, s.skyBottom[2] + (s.skyTop[2] - s.skyBottom[2]) * k];
}

/** The triangle's normal (unit, as its corners go round). */
function normalOf(tris: Float32Array, tri: number): V {
  const p = tri * 9;
  const e1: V = [tris[p + 3] - tris[p], tris[p + 4] - tris[p + 1], tris[p + 5] - tris[p + 2]];
  const e2: V = [tris[p + 6] - tris[p], tris[p + 7] - tris[p + 1], tris[p + 8] - tris[p + 2]];
  return norm([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]);
}

/** Can the sun be seen from here (through glass: partly)? */
function sunSeen(s: PTScene, bvh: BVH, p: V, r: () => number, eps: number): number {
  const d = inCone(s.sunDir as V, s.sunSpread, r);
  if (d[2] <= 0 && s.floorZ !== null) return 0;
  let o: V = [p[0] + d[0] * eps, p[1] + d[1] * eps, p[2] + d[2] * eps];
  let through = 1;
  for (let k = 0; k < 6; k++) {
    const h = intersect(bvh, s.tris, o[0], o[1], o[2], d[0], d[1], d[2], Infinity, false);
    if (!h) return through;
    const m = s.mats[s.triMat[h.tri]];
    // (A face's look lies on its body: the body itself is what shades.)
    if (m.overlay) {
      o = [o[0] + d[0] * (h.t + eps), o[1] + d[1] * (h.t + eps), o[2] + d[2] * (h.t + eps)];
      continue;
    }
    if (m.trans <= 0) return 0;
    through *= m.trans * 0.9;
    o = [o[0] + d[0] * (h.t + eps), o[1] + d[1] * (h.t + eps), o[2] + d[2] * (h.t + eps)];
  }
  return through;
}

/**
 * One path's light along a camera ray (`a`: alpha - 0 where only a transparent backdrop is seen). `eps`: how far off
 * a surface a new ray starts (the scene's size times a little).
 */
export function radiance(s: PTScene, bvh: BVH, o: V, d: V, r: () => number, eps: number): [number, number, number, number] {
  let L: RGB = [0, 0, 0];
  let T: RGB = [1, 1, 1];
  let origin = o;
  let dir = norm(d);
  // (Rays gone through the clear part of a decal: not bounces, but not for ever either.)
  let through = 0;
  for (let bounce = 0; bounce <= s.depth; bounce++) {
    const h = intersect(bvh, s.tris, origin[0], origin[1], origin[2], dir[0], dir[1], dir[2], Infinity);
    // The floor: met before the model (or with nothing in the way) going down.
    const tf = s.floorZ !== null && dir[2] < -1e-9 ? (s.floorZ - origin[2]) / dir[2] : Infinity;
    if ((!h || tf < h.t) && tf > 0 && tf < Infinity) {
      const p: V = [origin[0] + dir[0] * tf, origin[1] + dir[1] * tf, origin[2] + dir[2] * tf];
      // Shadows only: how much of the sun and of the sky above is hidden from this point.
      const sunV = sunSeen(s, bvh, p, r, eps);
      const up = cosineDir([0, 0, 1], r);
      const skyV = intersect(bvh, s.tris, p[0], p[1], p[2] + eps, up[0], up[1], up[2], Infinity, true) ? 0 : 1;
      const lit = 0.6 * sunV + 0.4 * skyV;
      const dark = 1 - s.shadow * (1 - lit);
      if (bounce === 0) {
        if (!s.backdrop) return [0, 0, 0, s.shadow * (1 - lit)];
        return [s.backdrop[0] * dark, s.backdrop[1] * dark, s.backdrop[2] * dark, 1];
      }
      const g = s.backdrop ?? s.skyBottom;
      return [L[0] + T[0] * g[0] * dark, L[1] + T[1] * g[1] * dark, L[2] + T[2] * g[2] * dark, 1];
    }
    if (!h) {
      if (bounce === 0) return s.backdrop ? [s.backdrop[0], s.backdrop[1], s.backdrop[2], 1] : [0, 0, 0, 0];
      const e = skyLight(s, dir);
      return [L[0] + T[0] * e[0], L[1] + T[1] * e[1], L[2] + T[2] * e[2], 1];
    }
    let m = s.mats[s.triMat[h.tri]];
    const p: V = [origin[0] + dir[0] * h.t, origin[1] + dir[1] * h.t, origin[2] + dir[2] * h.t];
    if (m.tex !== undefined) {
      const c = texel(s, m, h.tri, h.u, h.v);
      // Clear there (as much as it is clear): on to what is under it, this not counted as a bounce.
      if (c && r() >= c[3] && through < 8) {
        through++;
        bounce--;
        origin = [p[0] + dir[0] * eps, p[1] + dir[1] * eps, p[2] + dir[2] * eps];
        continue;
      }
      if (c) m = { ...m, color: [m.color[0] * c[0], m.color[1] * c[1], m.color[2] * c[2]] };
    }
    let n = normalOf(s.tris, h.tri);
    const entering = dot(n, dir) < 0;
    if (!entering) n = [-n[0], -n[1], -n[2]];
    if (m.glow > 0) L = [L[0] + T[0] * m.color[0] * m.glow, L[1] + T[1] * m.color[1] * m.glow, L[2] + T[2] * m.color[2] * m.glow];
    const cos = -dot(dir, n);
    const rough2 = m.rough * m.rough;
    const glossy = (base: V): V => {
      for (let k = 0; k < 4; k++) {
        const g = rough2 > 1e-4 ? inCone(base, rough2 * 1.2, r) : base;
        if (dot(g, n) > 0) return g;
      }
      return base;
    };
    let next: V;
    if (m.trans > 0 && r() < m.trans) {
      // Glass: reflected or bent in (or out), as the angle has it.
      const eta = entering ? 1 / 1.5 : 1.5;
      const sin2 = eta * eta * (1 - cos * cos);
      if (sin2 > 1 || r() < fresnel(cos, 0.04)) next = glossy(reflect(dir, n));
      else {
        const k = eta * cos - Math.sqrt(1 - sin2);
        next = norm([eta * dir[0] + k * n[0], eta * dir[1] + k * n[1], eta * dir[2] + k * n[2]]);
        T = [T[0] * (0.2 + 0.8 * m.color[0]), T[1] * (0.2 + 0.8 * m.color[1]), T[2] * (0.2 + 0.8 * m.color[2])];
        // (Going in: start just past the surface, on the far side.)
        origin = [p[0] - n[0] * eps, p[1] - n[1] * eps, p[2] - n[2] * eps];
        dir = next;
        continue;
      }
    } else if (r() < m.metal) {
      // Metal: a reflection in its own colour.
      next = glossy(reflect(dir, n));
      T = [T[0] * m.color[0], T[1] * m.color[1], T[2] * m.color[2]];
    } else if (r() < Math.max(fresnel(cos, 0.04) * (1 - m.rough * 0.7), m.coat * fresnel(cos, 0.05))) {
      // The shine on paint and plastic: white, sharper with varnish.
      next = m.coat > 0 ? reflect(dir, n) : glossy(reflect(dir, n));
    } else {
      // Paint and plastic: its colour, the sun on it, and light from everywhere around.
      T = [T[0] * m.color[0], T[1] * m.color[1], T[2] * m.color[2]];
      const ns = dot(n, s.sunDir as V);
      if (ns > 0) {
        const seen = sunSeen(s, bvh, p, r, eps);
        // (A matte surface sends the sun's light out evenly: its colour × the light on it ÷ π.)
        const k = (ns * seen) / Math.PI;
        if (seen > 0) L = [L[0] + T[0] * s.sun[0] * k, L[1] + T[1] * s.sun[1] * k, L[2] + T[2] * s.sun[2] * k];
      }
      next = cosineDir(n, r);
    }
    // Paths that carry little light end now and then, the others weighed up for it.
    if (bounce >= 3) {
      const q = Math.max(T[0], T[1], T[2]);
      if (r() > q) break;
      T = [T[0] / q, T[1] / q, T[2] / q];
    }
    origin = [p[0] + n[0] * eps, p[1] + n[1] * eps, p[2] + n[2] * eps];
    dir = next;
  }
  return [L[0], L[1], L[2], 1];
}

/** The camera as rays: where from, which way for each spot of the picture (-1..1 across and up). */
export interface PTCamera {
  pos: RGB;
  fwd: RGB;
  right: RGB;
  up: RGB;
  /** Perspective: tan of half the angle across and up. Orthographic: half the width and height. */
  halfW: number;
  halfH: number;
  ortho: boolean;
  /** Depth of field (a perspective camera): the lens's opening (its radius, in the scene's units; 0 or missing: all
   *  sharp) and how far ahead the sharp plane is, along `fwd`. */
  lens?: number;
  focus?: number;
}

/**
 * One sample for every pixel of the rows y0..y1, added into `sum` (4 a pixel: linear light and alpha). Each pixel's
 * sample lands at a random spot within it (smooth edges).
 */
export function samplePass(s: PTScene, bvh: BVH, cam: PTCamera, width: number, height: number, seed: number, sum: Float32Array, eps: number, y0 = 0, y1 = height): void {
  const r = rng(seed);
  for (let y = y0; y < y1; y++)
    for (let x = 0; x < width; x++) {
      const sx = ((x + r()) / width) * 2 - 1;
      const sy = 1 - ((y + r()) / height) * 2;
      let o: V, d: V;
      if (cam.ortho) {
        o = [cam.pos[0] + cam.right[0] * sx * cam.halfW + cam.up[0] * sy * cam.halfH, cam.pos[1] + cam.right[1] * sx * cam.halfW + cam.up[1] * sy * cam.halfH, cam.pos[2] + cam.right[2] * sx * cam.halfW + cam.up[2] * sy * cam.halfH];
        d = cam.fwd as V;
      } else {
        o = cam.pos as V;
        // (Not normalised yet: its length along `fwd` is 1, so `focus` times it is the point on the sharp plane.)
        d = [cam.fwd[0] + cam.right[0] * sx * cam.halfW + cam.up[0] * sy * cam.halfH, cam.fwd[1] + cam.right[1] * sx * cam.halfW + cam.up[1] * sy * cam.halfH, cam.fwd[2] + cam.right[2] * sx * cam.halfW + cam.up[2] * sy * cam.halfH];
        if (cam.lens && cam.focus) {
          // A thin lens: the ray starts anywhere on the lens's opening and goes through the same point of the sharp
          // plane - what is on that plane stays sharp, the rest spreads over a circle.
          const f: V = [o[0] + d[0] * cam.focus, o[1] + d[1] * cam.focus, o[2] + d[2] * cam.focus];
          const rr = Math.sqrt(r()) * cam.lens;
          const a = 2 * Math.PI * r();
          const ax = rr * Math.cos(a);
          const ay = rr * Math.sin(a);
          o = [o[0] + cam.right[0] * ax + cam.up[0] * ay, o[1] + cam.right[1] * ax + cam.up[1] * ay, o[2] + cam.right[2] * ax + cam.up[2] * ay];
          d = [f[0] - o[0], f[1] - o[1], f[2] - o[2]];
        }
        d = norm(d);
      }
      const c = radiance(s, bvh, o, d, r, eps);
      const i = (y * width + x) * 4;
      // (Light weighed by alpha, as the raster render does: edges against nothing keep their colour.)
      sum[i] += c[0] * c[3];
      sum[i + 1] += c[1] * c[3];
      sum[i + 2] += c[2] * c[3];
      sum[i + 3] += c[3];
    }
}

/** Filmic tone curve (ACES fit), linear → 0-1. */
export const aces = (x: number) => Math.max(0, Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));
/** The light that comes out of the tone curve as `y` (0-1): the curve worked back (by halving). */
export function acesInverse(y: number): number {
  const t = Math.min(0.999, Math.max(0, y));
  let lo = 0, hi = 1000;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (aces(mid) < t) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
/** Linear light → sRGB 0-255. */
export const toSRGB = (x: number) => Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055));
/** sRGB #rrggbb → linear. */
export function linearOf(hex: string): RGB {
  const h = hex.replace("#", "");
  const c = (i: number) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return h.length >= 6 ? [c(0), c(2), c(4)] : [0.8, 0.8, 0.8];
}

/** The sums as picture bytes (RGBA), averaged over `n` samples, exposed and tone-mapped. */
export function develop(sum: Float32Array, n: number, exposure: number, out: Uint8ClampedArray): void {
  for (let i = 0; i < sum.length; i += 4) {
    const a = sum[i + 3];
    if (a <= 0) {
      out[i + 3] = 0;
      continue;
    }
    out[i] = toSRGB(aces((sum[i] / a) * exposure));
    out[i + 1] = toSRGB(aces((sum[i + 1] / a) * exposure));
    out[i + 2] = toSRGB(aces((sum[i + 2] / a) * exposure));
    out[i + 3] = Math.round((255 * a) / Math.max(1, n));
  }
}
