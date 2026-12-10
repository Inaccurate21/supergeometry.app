// Moments of inertia on a mesh: a box's and a rotated box's against the textbook, a cylinder's close to it, the
// parallel axes, and the principal axes found.
import { check, done } from "./kit";
import { meshInertia, principal, shifted } from "../src/kernel/inertia";

/** A box a×b×c at (x,y,z), as a mesh wound outwards. */
function box(a: number, b: number, c: number, at = [0, 0, 0], turn = 0) {
  const v: number[] = [];
  for (const z of [0, c]) for (const y of [0, b]) for (const x of [0, a]) {
    // (Turned about Z by `turn`, about the box's corner, then moved.)
    const X = x * Math.cos(turn) - y * Math.sin(turn), Y = x * Math.sin(turn) + y * Math.cos(turn);
    v.push(X + at[0], Y + at[1], z + at[2]);
  }
  const f = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const t: number[] = [];
  for (const [p, q, r, s] of f) t.push(p, q, r, p, r, s);
  return { v, t };
}
const near = (x: number, y: number, rel = 1e-9) => Math.abs(x - y) <= rel * Math.max(1, Math.abs(y));

const b = box(10, 20, 30, [100, -50, 7]);
const m = meshInertia(b.v, b.t);
check("a box's volume", near(m.volume, 6000));
check("its centre", near(m.center[0], 105) && near(m.center[1], -40) && near(m.center[2], 22));
const M = m.volume;
check("Ixx = m(b²+c²)/12", near(m.tensor[0], (M * (400 + 900)) / 12), String(m.tensor[0]));
check("Iyy, Izz too, and no products", near(m.tensor[4], (M * (100 + 900)) / 12) && near(m.tensor[8], (M * (100 + 400)) / 12) && Math.abs(m.tensor[1]) < 1e-6 && Math.abs(m.tensor[5]) < 1e-6);
const inv = meshInertia(b.v, Array.from(b.t).reverse());
check("wound inside out: the same", near(inv.volume, 6000) && near(inv.tensor[0], m.tensor[0]));

const r = box(10, 20, 30, [0, 0, 0], Math.PI / 6);
const pr = principal(meshInertia(r.v, r.t).tensor);
check("turned 30°: products appear, the principal moments are the box's", near(pr.moments[0], (M * 500) / 12, 1e-7) && near(pr.moments[2], (M * 1300) / 12, 1e-7), pr.moments.join());
const ax = pr.axes[2];
check("…and the axis of the largest is the box's X turned 30°", near(Math.abs(ax[0]), Math.cos(Math.PI / 6), 1e-6) && near(Math.abs(ax[1]), 0.5, 1e-6));

// A cylinder r=5, h=20, of 256 sides: Izz = m r²/2.
const n = 256, v: number[] = [0, 0, 0, 0, 0, 20], t: number[] = [];
for (let i = 0; i < n; i++) v.push(5 * Math.cos((2 * Math.PI * i) / n), 5 * Math.sin((2 * Math.PI * i) / n), 0, 5 * Math.cos((2 * Math.PI * i) / n), 5 * Math.sin((2 * Math.PI * i) / n), 20);
for (let i = 0; i < n; i++) {
  const a0 = 2 + 2 * i, a1 = 2 + 2 * ((i + 1) % n);
  t.push(0, a1, a0, 1, a0 + 1, a1 + 1, a0, a1, a1 + 1, a0, a1 + 1, a0 + 1);
}
const cy = meshInertia(v, t);
check("a cylinder: Izz = m r²/2, to 0.1%", near(cy.tensor[8], (cy.volume * 25) / 2, 1e-3), String(cy.tensor[8] / ((cy.volume * 25) / 2)));
check("Ixx = m(3r²+h²)/12", near(cy.tensor[0], (cy.volume * (75 + 400)) / 12, 1e-3));
const end = shifted(cy.tensor, cy.volume, cy.center, [0, 0, 0]);
check("about its end (parallel axes): m(3r²+4h²)/12", near(end[0], (cy.volume * (75 + 1600)) / 12, 1e-3) && near(end[8], cy.tensor[8], 1e-9));
done();
