// Run: npx tsx tests/generategeometry.test.ts - Generate Geometry: a 3D Sketch's closed shapes made faces, sewn - a
// solid where they close all round, the rest a surface. On a 40 x 30 x 20 block, the sketch on its top: a tetrahedron's
// six edges from three corners of the top down to the corner under the first (the triangle on the top on the sketch's
// plane, the other three on loop planes) - a solid of 40 x 30 x 20 / 6 = 4000, four faces, sound; its corner moved
// 10 lower, the step follows: 6000. Two of its triangles only: a surface of two faces, no solid. No closed shape: said.
import { after, block, check, done, health } from "./kit";
import { bodies } from "./kit";
import { measureArea } from "replicad";
import type { Feature, SketchEntity, Vec3 } from "../src/doc/types";

let n = 0;
const straight = (a: Vec3, b: Vec3): SketchEntity => ({ id: `l${n++}`, kind: "spline", points: [[a[0], a[1]], [b[0], b[1]]], z: [a[2] - 20, b[2] - 20], closed: false, mode: "fit", on: "b" }) as SketchEntity;
const sk = (es: SketchEntity[]): Feature => ({ id: "k", name: "Sketch 02", type: "sketch", plane: { origin: [0, 0, 20], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: es }) as Feature;
const gen = { id: "g", name: "Generate Geometry 01", type: "generate", sketch: "k" } as Feature;
const tetra = (d: Vec3) => {
  const [A, B, C] = [[0, 0, 20], [40, 0, 20], [0, 30, 20]] as Vec3[];
  return [straight(A, B), straight(B, C), straight(C, A), straight(A, d), straight(B, d), straight(C, d)];
};

{
  const { errors } = await after([...block("b", 40, 30, 20), sk(tetra([0, 0, 0])), gen], "b");
  const g = bodies().get("g");
  const h = g && health(g);
  check("a tetrahedron's six edges: one solid of 4000, four faces, sound", !errors.length && !!h && h.healthy && Math.abs(h.volume - 4000) < 1e-3 && g!.faces.length === 4 && !bodies().has("g:1"), { errors, v: h?.volume, faces: g?.faces.length });
  const b = bodies().get("b");
  check("the block itself as it was (24000)", !!b && Math.abs(health(b).volume - 24000) < 1e-3, { v: b && health(b).volume });
}
{
  const { errors } = await after([...block("b", 40, 30, 20), sk(tetra([0, 0, -10])), gen], "b");
  const h = bodies().get("g") && health(bodies().get("g")!);
  check("its corner moved 10 lower: the step follows, 6000", !errors.length && !!h && h.healthy && Math.abs(h.volume - 6000) < 1e-3, { errors, v: h?.volume });
}
{
  // The top triangle and the front one only (A, B, C on the top; A, B, D down the front).
  const [A, B, C, D] = [[0, 0, 20], [40, 0, 20], [0, 30, 20], [0, 0, 0]] as Vec3[];
  const { errors } = await after([...block("b", 40, 30, 20), sk([straight(A, B), straight(B, C), straight(C, A), straight(B, D), straight(D, A)]), gen], "b");
  const g = bodies().get("g");
  check("two triangles meeting at an edge: a surface of two faces, no solid", !errors.length && !!g && g.faces.length === 2 && !g.wrapped.IsNull() && Math.abs(health(g).volume) < 1e-6, { errors, faces: g?.faces.length, v: g && health(g).volume });
}
{
  // A wireframe cube of 10 standing on the top (its floor on the sketch's plane), a diagonal across one side too: a
  // solid of 1000 with six faces (the side the diagonal splits is one face again).
  const c = (x: number, y: number, z: number): Vec3 => [10 + x * 10, 10 + y * 10, 20 + z * 10];
  const sq = (z: number) => [c(0, 0, z), c(1, 0, z), c(1, 1, z), c(0, 1, z)];
  const es = [...[0, 1].flatMap((z) => sq(z).map((p, i, all) => straight(p, all[(i + 1) % 4]))), ...sq(0).map((p, i) => straight(p, sq(1)[i])), straight(c(0, 0, 0), c(1, 0, 1))];
  const { errors } = await after([...block("b", 40, 30, 20), sk(es), gen], "b");
  const g = bodies().get("g");
  const h = g && health(g);
  check("a wireframe cube with a diagonal across a side: a solid of 1000, six faces, sound", !errors.length && !!h && h.healthy && Math.abs(h.volume - 1000) < 1e-3 && g!.faces.length === 6, { errors, v: h?.volume, faces: g?.faces.length });
}
{
  // Between two bodies: a second block 20 off to the right (x 60 to 100); the corners of the facing sides joined -
  // each side's square drawn on its own body, four lines across the gap. A solid of 20 x 30 x 20 = 12000 between them.
  const side = (x: number, on: string) => {
    const q: Vec3[] = [[x, 0, 0], [x, 30, 0], [x, 30, 20], [x, 0, 20]];
    return q.map((p, i) => ({ ...straight(p, q[(i + 1) % 4]), on }) as SketchEntity);
  };
  const across = ([[0, 0], [30, 0], [30, 20], [0, 20]] as const).map(([y, z]) => straight([40, y, z], [60, y, z]));
  const { errors } = await after([...block("b", 40, 30, 20), ...block("c", 40, 30, 20, [60, 0, 0]), sk([...side(40, "b"), ...side(60, "c"), ...across]), gen], "b");
  const g = bodies().get("g");
  const h = g && health(g);
  check("between two blocks: their facing sides' corners joined - a solid of 12000 across the gap, sound", !errors.length && !!h && h.healthy && Math.abs(h.volume - 12000) < 1e-3 && g!.faces.length === 6, { errors, v: h?.volume, faces: g?.faces.length });
}
{
  // A frame as a wireframe on the top: a box 30 x 30 x 5 with a 10 x 10 hole through it, the hole's four walls drawn.
  // Its top and bottom each a square in a square: a ring, the inner square the hole. Both were filled, so it came out
  // a solid block of 4500 and the inner walls a loose surface. Now a frame of 4000, ten faces. A square drawn on the
  // top with no walls still lies in the top face.
  const box = (x0: number, y0: number, z0: number, w: number, h: number): SketchEntity[] => {
    const c = (x: number, y: number, z: number): Vec3 => [x0 + x * w, y0 + y * w, z0 + z * h];
    const sq = (z: number) => [c(0, 0, z), c(1, 0, z), c(1, 1, z), c(0, 1, z)];
    return [...[0, 1].flatMap((z) => sq(z).map((p, i, all) => straight(p, all[(i + 1) % 4]))), ...sq(0).map((p, i) => straight(p, sq(1)[i]))];
  };
  const { errors } = await after([...block("b", 40, 30, 20), sk([...box(5, 0, 20, 30, 5), ...box(15, 10, 20, 10, 5)]), gen], "b");
  const g = bodies().get("g");
  const h = g && health(g);
  check("a frame's wireframe with a hole through: a solid of 4000, ten faces, nothing loose", !errors.length && !!h && h.healthy && Math.abs(h.volume - 4000) < 1e-3 && g!.faces.length === 10 && !bodies().has("g:surface"), { errors, v: h?.volume, faces: g?.faces.length, loose: bodies().has("g:surface") });
  const q: Vec3[] = [[15, 10, 25], [25, 10, 25], [25, 20, 25], [15, 20, 25]];
  const { errors: e2 } = await after([...block("b", 40, 30, 20), sk([...box(5, 0, 20, 30, 5), ...q.map((p, i) => straight(p, q[(i + 1) % 4]))]), gen], "b");
  const h2 = bodies().get("g") && health(bodies().get("g")!);
  check("the same box with only a square drawn on its top: a solid block of 4500", !e2.length && !!h2 && h2.healthy && Math.abs(h2.volume - 4500) < 1e-3, { errors: e2, v: h2?.volume });
}
{
  // A house on the top: a box 20 x 20 x 10 drawn whole (its top square too), a roof 5 high on it - 5000. The top
  // square is a wall inside it, its lines across the gable ends inside those faces. Each corner a hair off (as taps
  // on a face's picture land), the skin was sewn through that square by chance and no solid came out. Now the house,
  // the square left over as a surface.
  const off = (p: Vec3): Vec3 => p.map((v, k) => v + 2e-5 * Math.sin(p[0] * 7.3 + p[1] * 3.1 + p[2] * 5.7 + k * 2.2)) as Vec3;
  const b = (x: number, y: number, z: number) => off([10 + x, 5 + y, 20 + z]);
  const [A, B, C, D] = [b(0, 0, 0), b(20, 0, 0), b(20, 20, 0), b(0, 20, 0)];
  const [A2, B2, C2, D2] = [b(0, 0, 10), b(20, 0, 10), b(20, 20, 10), b(0, 20, 10)];
  const [R1, R2] = [b(10, 0, 15), b(10, 20, 15)];
  const pairs: [Vec3, Vec3][] = [[A, B], [B, C], [C, D], [D, A], [A, A2], [B, B2], [C, C2], [D, D2], [A2, B2], [B2, C2], [C2, D2], [D2, A2], [A2, R1], [R1, B2], [D2, R2], [R2, C2], [R1, R2]];
  const { errors } = await after([...block("b", 40, 30, 20), sk(pairs.map(([p, q]) => straight(p, q))), gen], "b");
  const g = bodies().get("g");
  const h = g && health(g);
  check("a house drawn as a box with a roof on it, its corners a hair off: a solid of 5000, seven faces", !errors.length && !!h && h.healthy && Math.abs(h.volume - 5000) < 1e-2 && g!.faces.length === 7, { errors, v: h?.volume, faces: g?.faces.length });
}
{
  // A wireframe cube of 10 standing on the top, its top front edge rounded 1: 1000 - (1 - pi/4) x 10. The solid came
  // out turned inside out with its faces turned back, so the kernel's round came out broken and the app's own was
  // built, with a note saying so. Now the kernel's round, no note. A step saved before that is built as it was.
  const c = (x: number, y: number, z: number): Vec3 => [10 + x * 10, 10 + y * 10, 20 + z * 10];
  const sq = (z: number) => [c(0, 0, z), c(1, 0, z), c(1, 1, z), c(0, 1, z)];
  const es = [...[0, 1].flatMap((z) => sq(z).map((p, i, all) => straight(p, all[(i + 1) % 4]))), ...sq(0).map((p, i) => straight(p, sq(1)[i]))];
  const round = { id: "r", name: "Fillet 01", type: "fillet", edges: [{ body: "g", mid: [15, 10, 30], dir: [1, 0, 0], length: 10 }], radius: 1 } as Feature;
  const { r, errors } = await after([...block("b", 40, 30, 20), sk(es), gen, round], "g");
  const h = bodies().get("g") && health(bodies().get("g")!);
  const notes = (r.notes ?? []).map((x) => x.message);
  check("a wireframe cube's top edge rounded 1: the kernel's round, sound, no note", !errors.length && !notes.length && !!h && h.healthy && Math.abs(h.volume - (1000 - (1 - Math.PI / 4) * 10)) < 1e-6, { errors, notes, v: h?.volume });
  // One top corner moved 3 up: the top and two sides no longer flat, no solid - an open surface, and the step says so.
  const moved = es.map((e) => {
    const z = (e as { z: number[] }).z.map((v, k) => (v === 10 && e.kind === "spline" && e.points[k][0] === 20 && e.points[k][1] === 20 ? 13 : v));
    return { ...e, z } as SketchEntity;
  });
  const { r: rm, errors: em } = await after([...block("b", 40, 30, 20), sk(moved), gen], "g");
  const gm = bodies().get("g");
  const said = (rm.notes ?? []).map((x) => x.message);
  check("a corner moved off the top's plane: an open surface, and a note says no solid closes", !em.length && !!gm && Math.abs(health(gm).volume) < 1e-6 && said.some((m) => /close no solid/.test(m)), { errors: em, notes: said });
  check("the whole cube has no such note", !notes.some((m) => /close no solid/.test(m)), { notes });
  const { errors: e3 } = await after([...block("b", 40, 30, 20), sk(es), { ...gen, gen: 3 } as Feature], "g");
  const h3 = bodies().get("g") && health(bodies().get("g")!);
  check("the same cube from a step saved before: 1000, sound", !e3.length && !!h3 && h3.healthy && Math.abs(h3.volume - 1000) < 1e-6, { errors: e3, v: h3?.volume });
}
{
  // Faces meeting inside: three faces at each edge of a face between two parts. A cube of 10 with a pyramid 5 high
  // drawn on it (the cube's top square inside): 1000 + 500 / 3, nine faces, the square inside it left out. A diamond
  // (two pyramids on one square, 10 up and 10 down): 2000 / 3, eight faces. A box 20 x 10 x 5 with a 10 x 10 x 5 box
  // on its left half: 1500. Each came out an open surface. A step saved before builds as it did.
  const wire = (pts: Vec3[], pairs: [number, number][]) => pairs.map(([i, j]) => straight(pts[i], pts[j]));
  const box = (x: number, y: number, z: number, w: number, d: number, h: number) => {
    const p: Vec3[] = [[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]];
    const pts = [...p, ...p.map(([a, b, c]) => [a, b, c + h] as Vec3)];
    return wire(pts, [0, 1, 2, 3].flatMap((i) => [[i, (i + 1) % 4], [4 + i, 4 + ((i + 1) % 4)], [i, 4 + i]] as [number, number][]));
  };
  const roof = [...box(10, 10, 20, 10, 10, 10), ...([[10, 10], [20, 10], [20, 20], [10, 20]] as const).map(([x, y]) => straight([x, y, 30], [15, 15, 35]))];
  const sq: Vec3[] = [[10, 10, 30], [20, 10, 30], [20, 20, 30], [10, 20, 30]];
  const diamond = [...wire(sq, [[0, 1], [1, 2], [2, 3], [3, 0]]), ...sq.map((p) => straight(p, [15, 15, 40])), ...sq.map((p) => straight(p, [15, 15, 20]))];
  const stepped = [...box(5, 5, 20, 20, 10, 5), ...box(5, 5, 25, 10, 10, 5)];
  for (const [name, es, v, faces] of [["a cube with a pyramid on it", roof, 1000 + 500 / 3, 9], ["a diamond", diamond, 2000 / 3, 8], ["a box on half of another", stepped, 1500, 8]] as const) {
    const { errors } = await after([...block("b", 40, 30, 20), sk([...es]), gen], "g");
    const g = bodies().get("g");
    const h = g && health(g);
    check(`${name}: one solid of ${+v.toFixed(3)}, ${faces} faces, sound, the face inside left out`, !errors.length && !!h && h.healthy && Math.abs(h.volume - v) < 1e-6 && g!.faces.length === faces && !bodies().has("g:surface"), { errors, v: h?.volume, faces: g?.faces.length });
  }
  // The same roofed cube a hundred times smaller (every face of the skin was taken as inside), and a box 20 x 10 x 5
  // with a roof 5 high on its right half (the box's top one face, half under the roof: all of it was left over): the
  // solid right, and the face inside left out.
  const small = roof.map((e) => ({ ...e, points: e.points.map(([x, y]) => [10 + (x - 10) / 100, 10 + (y - 10) / 100]), z: (e as { z: number[] }).z.map((v) => v / 100) }) as SketchEntity);
  const half = [...box(5, 5, 20, 20, 10, 5), straight([15, 5, 25], [20, 5, 30]), straight([20, 5, 30], [25, 5, 25]), straight([15, 15, 25], [20, 15, 30]), straight([20, 15, 30], [25, 15, 25]), straight([20, 5, 30], [20, 15, 30]), straight([15, 5, 25], [15, 15, 25])];
  for (const [name, es, v, a] of [["the roofed cube at a hundredth", small, (1000 + 500 / 3) / 1e6, 0.01], ["a box with a roof on its right half", half, 1250, 100]] as const) {
    const { errors } = await after([...block("b", 40, 30, 20), sk([...es]), gen], "g");
    const h = bodies().get("g") && health(bodies().get("g")!);
    const left = bodies().get("g:surface");
    check(`${name}: ${v.toPrecision(6)}, the face inside (${a}) left out`, !errors.length && !!h && h.healthy && Math.abs(h.volume - v) < v * 1e-6 && !left, { errors, v: h?.volume, left: left && measureArea(left) });
  }
  // A diamond on a 100-sided middle (250 faces, 50 of them cuts through the middle all meeting along one line): left
  // as it was built before, quickly. Looking for its rooms took 8 s and could break the engine down.
  const ring: Vec3[] = Array.from({ length: 100 }, (_, i) => [20 + 10 * Math.cos((Math.PI * i) / 50), 15 + 10 * Math.sin((Math.PI * i) / 50), 30]);
  const big = [...ring.map((p, i) => straight(p, ring[(i + 1) % 100])), ...ring.map((p) => straight(p, [20, 15, 40])), ...ring.map((p) => straight(p, [20, 15, 20]))];
  const t0 = Date.now();
  const { errors: eb, r: rb } = await after([...block("b", 40, 30, 20), sk(big), gen], "g");
  const ms = Date.now() - t0;
  check("a diamond on a 100-sided middle: built with no error, in under 3 s", !eb.length && ms < 3000 && bodies().has("g"), { errors: eb, ms });
  // ...and its note says why it is an open surface (it said a point may be off its plane or a line gone).
  const why = (rb.notes ?? []).map((n) => n.message).join();
  check("...its note: too many faces for the walls inside to be worked out", /too many faces \(\d+; the most is 128\)/.test(why) && !/a line taken out/.test(why), why);
  // A box of 200 standing on the sketch's plane, one corner of its bottom 0.001 off it (as taps on a big body's face
  // land; the same on its top is taken as flat): a solid of 8,000,000. Its bottom was no shape anywhere, and no solid.
  const lift = box(-100, -100, 20, 200, 200, 200).map((e) => ({ ...e, z: (e as { z: number[] }).z.map((v, k) => (v === 0 && e.kind === "spline" && e.points[k][0] === 100 && e.points[k][1] === 100 ? 1e-3 : v)) }) as SketchEntity);
  const { errors: el } = await after([...block("b", 40, 30, 20), sk(lift), gen], "g");
  const hl = bodies().get("g") && health(bodies().get("g")!);
  check("a box of 200 with a bottom corner 0.001 off the sketch's plane: a solid of 8,000,000", !el.length && !!hl && hl.healthy && Math.abs(hl.volume - 8e6) < 8e6 * 1e-6, { errors: el, v: hl?.volume });
  const { errors: e3 } = await after([...block("b", 40, 30, 20), sk(roof), { ...gen, gen: 3 } as Feature], "g");
  const g3 = bodies().get("g");
  check("the cube with a pyramid from a step saved before: an open surface as it was", !e3.length && !!g3 && Math.abs(health(g3).volume) < 1e-6 && !bodies().has("g:surface"), { errors: e3 });
}
{
  const { errors } = await after([...block("b", 40, 30, 20), sk([straight([0, 0, 20], [40, 0, 20]), straight([40, 0, 20], [40, 30, 20])]), gen], "b");
  check("lines that close nothing: the step says so", errors.some((e) => /no closed shape/.test(e)), { errors });
}
// Walls inside the one solid made: two cubes drawn sharing a face, a box with a wall across, a box with two walls
// crossing - one solid each (2000, 3000, 4000) and nothing more (the walls were left over as a loose surface beside
// it). A fin standing on a cube's top (30), one through its side (100, half of it outside) and a triangle apart (50)
// stay as a surface. A step saved before keeps its walls.
{
  type P = [Vec3, Vec3];
  const box = (x1: number, y1: number, z1: number, xs: number[] = [], ys: number[] = []): P[] => {
    const out: P[] = [];
    const seg = (a: Vec3, b: Vec3, cuts: number[], ax: number) => {
      const at = [a[ax], ...cuts, b[ax]];
      for (let i = 0; i < at.length - 1; i++) {
        const p = [...a] as Vec3;
        const q = [...a] as Vec3;
        p[ax] = at[i];
        q[ax] = at[i + 1];
        out.push([p, q]);
      }
    };
    for (const z of [20, 20 + z1]) for (const y of [0, y1]) seg([0, y, z], [x1, y, z], xs, 0);
    for (const z of [20, 20 + z1]) for (const x of [0, x1]) seg([x, 0, z], [x, y1, z], ys, 1);
    for (const x of [0, x1]) for (const y of [0, y1]) out.push([[x, y, 20], [x, y, 20 + z1]]);
    return out;
  };
  // A wall across at x (or y), its lines split where another wall crosses it.
  const wall = (ax: 0 | 1, at: number, w: number, h: number, cuts: number[] = []): P[] => {
    const pt = (u: number, z: number): Vec3 => (ax === 0 ? [at, u, z] : [u, at, z]);
    const us = [0, ...cuts, w];
    const out: P[] = [];
    for (const z of [20, 20 + h]) for (let i = 0; i < us.length - 1; i++) out.push([pt(us[i], z), pt(us[i + 1], z)]);
    for (const u of [0, w]) out.push([pt(u, 20), pt(u, 20 + h)]);
    return out;
  };
  const fin: P[] = [[[0, 5, 30], [10, 5, 30]], [[0, 5, 30], [5, 5, 36]], [[10, 5, 30], [5, 5, 36]]];
  const through: P[] = [[[-5, 5, 20], [5, 5, 20]], [[5, 5, 20], [5, 5, 30]], [[5, 5, 30], [-5, 5, 30]], [[-5, 5, 30], [-5, 5, 20]]];
  const apart: P[] = [[[30, 0, 20], [40, 0, 20]], [[40, 0, 20], [30, 10, 20]], [[30, 10, 20], [30, 0, 20]]];
  for (const [name, ps, v, left] of [
    ["two cubes sharing a face", [...box(20, 10, 10, [10]), ...wall(0, 10, 10, 10)], 2000, 0],
    ["a box with a wall across", [...box(30, 10, 10, [12]), ...wall(0, 12, 10, 10)], 3000, 0],
    ["a box with two walls crossing", [...box(20, 20, 10, [10], [10]), ...wall(0, 10, 20, 10, [10]), ...wall(1, 10, 20, 10, [10]), [[10, 10, 20], [10, 10, 30]]], 4000, 0],
    ["a cube with a fin on its top", [...box(10, 10, 10, [], [5]), ...fin], 1000, 30],
    ["a cube with a fin through its side", [...box(10, 10, 10), ...through], 1000, 100],
    ["a cube and a triangle apart", [...box(10, 10, 10), ...apart], 1000, 50],
  ] as [string, P[], number, number][]) {
    for (const g of [3, 4]) {
      const { errors } = await after([...block("b", 40, 30, 20), sk(ps.map(([a, b]) => straight(a, b))), { ...gen, gen: g } as Feature], "g");
      const s = bodies().get("g");
      const h = s && health(s);
      const loose = bodies().get("g:surface");
      const a = loose ? measureArea(loose) : 0;
      // (Before: the walls inside left over too.)
      const want = g === 3 && !left ? (name.startsWith("a box with two") ? 400 : 100) : left;
      check(`gen ${g}: ${name}: a solid of ${v}, ${want ? `a surface of ${want} beside it` : "nothing beside it"}`, !errors.length && !!h && h.healthy && Math.abs(h.volume - v) < 1e-6 && Math.abs(a - want) < 1e-6, { errors, v: h?.volume, left: a });
    }
  }
}
done();
