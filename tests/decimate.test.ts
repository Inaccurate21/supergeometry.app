// Mesh simplification: a fine sphere and a fine box brought down to a fraction of their triangles, still closed,
// still the same shape (volume and size), and the box's flat faces folded down to almost nothing.
import { check, done } from "./kit";
import { decimate, stlOf, weld } from "../src/io/decimate";

function volume(p: ArrayLike<number>, t: ArrayLike<number>): number {
  let v = 0;
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3];
    v += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
  }
  return v;
}
function closed(t: ArrayLike<number>): boolean {
  const n = new Map<string, number>();
  for (let i = 0; i < t.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = t[i + k], b = t[i + ((k + 1) % 3)];
      const e = `${a},${b}`;
      n.set(e, (n.get(e) ?? 0) + 1);
    }
  // Each edge once each way round.
  for (const [e, c] of n) {
    const [a, b] = e.split(",");
    if (c !== 1 || n.get(`${b},${a}`) !== 1) return false;
  }
  return true;
}
// A sphere r=10, 64 × 32: each quad's corners apart (as the kernel writes faces), welded inside.
const pos: number[] = [], idx: number[] = [];
const S = (i: number, j: number) => {
  const th = (Math.PI * j) / 32, ph = (2 * Math.PI * i) / 64;
  return [10 * Math.sin(th) * Math.cos(ph), 10 * Math.sin(th) * Math.sin(ph), 10 * Math.cos(th)];
};
for (let i = 0; i < 64; i++)
  for (let j = 0; j < 32; j++) {
    const b = pos.length / 3;
    pos.push(...S(i, j), ...S(i, j + 1), ...S(i + 1, j + 1), ...S(i + 1, j));
    // (At the poles one of the two is a point: left out by the weld.)
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
const w = weld({ positions: pos, indices: idx });
check("welded: points shared, it is closed", w.positions.length / 3 === 64 * 31 + 2 && closed(w.indices), String(w.positions.length / 3));
const v0 = volume(w.positions, w.indices);
const d = decimate({ positions: pos, indices: idx }, 0.25);
const n0 = w.indices.length / 3, n1 = d.indices.length / 3;
check("a quarter of the triangles", n1 <= n0 * 0.26 && n1 >= n0 * 0.2, `${n0} → ${n1}`);
check("still closed", closed(d.indices));
check("the volume within 2%", Math.abs(volume(d.positions, d.indices) / v0 - 1) < 0.02, String(volume(d.positions, d.indices) / v0));
const far = Math.max(...Array.from({ length: d.positions.length / 3 }, (_, i) => Math.abs(Math.hypot(d.positions[3 * i], d.positions[3 * i + 1], d.positions[3 * i + 2]) - 10)));
check("every point still near the sphere (0.3 mm)", far < 0.3, String(far));

// A box 20×10×6 with each face cut into a 10×10 grid of quads: flat faces fold down to almost nothing, exactly.
const bp: number[] = [], bi: number[] = [];
const face = (o: number[], u: number[], v: number[]) => {
  const b = bp.length / 3;
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) bp.push(o[0] + (u[0] * i + v[0] * j) / 10, o[1] + (u[1] * i + v[1] * j) / 10, o[2] + (u[2] * i + v[2] * j) / 10);
  for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) {
    const a = b + i * 11 + j;
    bi.push(a, a + 11, a + 12, a, a + 12, a + 1);
  }
};
face([0, 0, 0], [0, 10, 0], [20, 0, 0]);
face([0, 0, 6], [20, 0, 0], [0, 10, 0]);
face([0, 0, 0], [20, 0, 0], [0, 0, 6]);
face([0, 10, 0], [0, 0, 6], [20, 0, 0]);
face([0, 0, 0], [0, 0, 6], [0, 10, 0]);
face([20, 0, 0], [0, 10, 0], [0, 0, 6]);
const bw = weld({ positions: bp, indices: bi });
check("the box is closed, volume 1200", closed(bw.indices) && Math.abs(volume(bw.positions, bw.indices) - 1200) < 1e-6);
// (Held to within a thousandth: the creases and corners stay, only what is flat goes.)
const bd = decimate({ positions: bp, indices: bi }, 0.01, 0.001);
check("its flat faces fold down to a few triangles", bd.indices.length / 3 <= 24, String(bd.indices.length / 3));
check("…exactly the same box", Math.abs(volume(bd.positions, bd.indices) - 1200) < 1e-6 && closed(bd.indices), `${volume(bd.positions, bd.indices)} ${closed(bd.indices)}`);
const stl = stlOf([bd]);
check("written as a binary STL: 84 + 50 a triangle", stl.length === 84 + 50 * (bd.indices.length / 3) && new DataView(stl.buffer).getUint32(80, true) === bd.indices.length / 3);
done();
