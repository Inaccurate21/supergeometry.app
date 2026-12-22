// A mesh with its big triangles cut small, so that colours and a bend show between the corners too: a flat face is two
// triangles as drawn, and all it could show was its four corners.

export interface FineMesh {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  /** The triangle of the mesh given that each is a piece of. */
  of: Uint32Array;
}

/** Every side longer than `most` halved, again and again (the side next to it halves too: no cracks), up to `limit` triangles. */
export function refined(m: { positions: ArrayLike<number>; normals: ArrayLike<number>; indices: ArrayLike<number> }, most: number, limit = 120000): FineMesh {
  const p = Array.from(m.positions);
  const n = Array.from(m.normals);
  let tris = Array.from(m.indices);
  let of = Array.from({ length: tris.length / 3 }, (_, t) => t);
  for (let round = 0; round < 12; round++) {
    const half = new Map<string, number>();
    const long = (a: number, b: number) => Math.hypot(p[3 * a] - p[3 * b], p[3 * a + 1] - p[3 * b + 1], p[3 * a + 2] - p[3 * b + 2]) > most;
    const mid = (a: number, b: number): number => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      let i = half.get(key);
      if (i !== undefined) return i;
      half.set(key, (i = p.length / 3));
      for (let k = 0; k < 3; k++) p.push((p[3 * a + k] + p[3 * b + k]) / 2);
      const v = [0, 1, 2].map((k) => n[3 * a + k] + n[3 * b + k]);
      const l = Math.hypot(v[0], v[1], v[2]) || 1;
      n.push(v[0] / l, v[1] / l, v[2] / l);
      return i;
    };
    const next: number[] = [];
    const from: number[] = [];
    let cut = false;
    for (let t = 0; t < tris.length; t += 3) {
      const v = [tris[t], tris[t + 1], tris[t + 2]];
      const s = [0, 1, 2].map((k) => long(v[k], v[(k + 1) % 3]));
      const many = Number(s[0]) + Number(s[1]) + Number(s[2]);
      const put = (...l: number[]) => (next.push(...l), from.push(of[t / 3]));
      if (!many) put(v[0], v[1], v[2]);
      else {
        cut = true;
        if (many === 3) {
          const [a, b, c] = [mid(v[0], v[1]), mid(v[1], v[2]), mid(v[2], v[0])];
          put(v[0], a, c);
          put(a, v[1], b);
          put(c, b, v[2]);
          put(a, b, c);
        } else if (many === 1) {
          const k = s.indexOf(true);
          const [a, b, c] = [v[k], v[(k + 1) % 3], v[(k + 2) % 3]];
          const h = mid(a, b);
          put(a, h, c);
          put(h, b, c);
        } else {
          const k = s.indexOf(false);
          const [a, b, c] = [v[k], v[(k + 1) % 3], v[(k + 2) % 3]];
          const [h, g] = [mid(b, c), mid(c, a)];
          put(a, b, h);
          put(a, h, g);
          put(g, h, c);
        }
      }
    }
    if (!cut || next.length / 3 > limit) break;
    ((tris = next), (of = from));
  }
  return { positions: Float32Array.from(p), normals: Float32Array.from(n), indices: Uint32Array.from(tris), of: Uint32Array.from(of) };
}
