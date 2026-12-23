// Run: npx tsx tests/work18.test.ts
// Etap 18 (work and big ones):
// - L126 step dependencies: what each step uses (its sketch, the body it works on as the last step left it) and what
//   uses it, from real steps built by the engine;
// - L129 courses: each step's check read off the project (a course started on a full project doesn't tick at once);
// - L124 ray tracing: the BVH finds the same nearest triangle as trying them all, a cube on the floor shades the
//   floor under it from the sun, glass lets the backdrop through, the picture develops (tone curve, alpha);
// - P14 importers in WebAssembly: the example pack's module (built from its .wat) reads a .tri file into an STL the
//   app reads; modules that ask for anything, or lack an export, are refused; a pack with one installs.
import { check, done, extrude, near, rect, sketch, XY, after } from "./kit";
import type { Feature } from "../src/doc/types";
import { dependents, featureDeps } from "../src/doc/deps";
import { COURSES, type CourseState } from "../src/ui/courses";
import { aces, buildBVH, develop, intersect, linearOf, radiance, rng, samplePass, type PTMat, type PTScene } from "../src/render/pathtrace";

// ------------------------------------------------------------------ L126 dependencies
{
  const s1 = sketch("s1", XY(), [rect("r", 0, 0, 40, 20)], "Sketch 1");
  const e1 = extrude("e1", s1, 10);
  const s2 = sketch("s2", XY(10), [rect("q", 5, 5, 15, 15)], "Sketch 2");
  const e2 = extrude("e2", s2, -4, "cut", { target: "e1" });
  const edge = { body: "e1", mid: [20, 0, 10] as [number, number, number], dir: [1, 0, 0] as [number, number, number], length: 40, steps: ["e1"] };
  const f1 = { id: "f1", name: "Fillet 1", type: "fillet", edges: [edge], radius: 2 } as unknown as Feature;
  const f2 = { id: "f2", name: "Fillet 2", type: "fillet", edges: [{ ...edge, mid: [20, 20, 10] }], radius: 1 } as unknown as Feature;
  const s3 = sketch("s3", XY(), [rect("z", 60, 0, 70, 10)], "Sketch 3");
  const e3 = extrude("e3", s3, 5);
  const fs = [s1, e1, s2, e2, f1, f2, s3, e3];
  const { errors } = await after(fs);
  check("the steps build (real input)", errors.length === 0, errors);
  const d = featureDeps(fs);
  check("an extrude uses its sketch", d.get("e1")!.uses.join() === "s1", d.get("e1"));
  check("the cut uses its sketch and the body it cuts", d.get("e2")!.uses.join() === "e1,s2", d.get("e2"));
  check("the first fillet uses the body as the cut left it (e1, e2)", d.get("f1")!.uses.join() === "e1,e2", d.get("f1"));
  check("the second fillet uses the first (the same body after it)", d.get("f2")!.uses.includes("f1"), d.get("f2"));
  check("the sketch is used by its extrude", d.get("s1")!.usedBy.join() === "e1", d.get("s1"));
  check("the block is used by the cut and both fillets", d.get("e1")!.usedBy.join() === "e2,f1,f2", d.get("e1"));
  check("a body apart uses nothing of the first", d.get("e3")!.uses.join() === "s3" && d.get("s3")!.usedBy.join() === "e3", d.get("e3"));
  const all = dependents(d, "s1").sort();
  check("everything resting on the first sketch: e1, e2, f1, f2 (not the other body)", all.join() === "e1,e2,f1,f2", all);
}

// ------------------------------------------------------------------ L129 courses
{
  check("five courses, each with a few steps", COURSES.length === 5 && COURSES.every((c) => c.steps.length >= 4 && c.minutes > 0), COURSES.map((c) => c.steps.length));
  const st = (features: Feature[], before: Feature[] = [], opened: string[] = [], bodies: string[] = []): CourseState => {
    const b = new Map<string, number>();
    for (const f of before) b.set(f.type, (b.get(f.type) ?? 0) + 1);
    b.set("*", before.length);
    return { features, bodies, tool: "select", opened: new Set(opened), before: b };
  };
  const box = COURSES.find((c) => c.id === "box")!;
  const s1 = sketch("s1", XY(), [rect("r", 0, 0, 60, 40)]);
  const e1 = extrude("e1", s1, 25);
  check("box: the sketch step done once a sketch is made", !box.steps[0].done!(st([])) && box.steps[0].done!(st([s1])));
  check("box: the rectangle drawn (4 lines)", box.steps[1].done!(st([s1])));
  check("box: extrude done", box.steps[2].done!(st([s1, e1])));
  check("box: a project that already had an extrude: a new one is needed", !box.steps[2].done!(st([s1, e1], [s1, e1])) && box.steps[2].done!(st([s1, e1, extrude("e2", s1, 3)], [s1, e1])));
  const fil = { id: "f", name: "F", type: "fillet", edges: [], radius: 3 } as unknown as Feature;
  check("box: the fillet step", box.steps[3].done!(st([s1, e1, fil])));
  const pr = COURSES.find((c) => c.id === "print")!;
  check("print: Print Check opened counts", pr.steps[1].done!(st([], [], ["printCheck"])) && !pr.steps[1].done!(st([])));
  check("print: a body on screen", pr.steps[0].done!(st([], [], [], ["b"])));
  const disc = COURSES.find((c) => c.id === "disc")!;
  const pat = { id: "p", name: "P", type: "transform", bodies: ["e1"], copy: true, op: { kind: "circular", axis: { kind: "z" }, count: 6, angle: 360 } } as unknown as Feature;
  check("disc: a circular pattern", disc.steps[3].done!(st([s1, e1, pat])));
  check("every step that lights tools names them", COURSES.every((c) => c.steps.every((s) => !s.tools || s.tools.length > 0)));
}

// ------------------------------------------------------------------ L124 ray tracing
{
  // The BVH: the same nearest triangle as all of them tried, for random rays among random triangles.
  const r = rng(7);
  const N = 2000;
  const tris = new Float32Array(N * 9);
  for (let i = 0; i < N; i++) {
    const c = [r() * 100, r() * 100, r() * 100];
    for (let k = 0; k < 9; k++) tris[i * 9 + k] = c[k % 3] + (r() - 0.5) * 6;
  }
  const bvh = buildBVH(tris);
  const brute = (o: number[], d: number[]) => {
    let best = Infinity;
    for (let i = 0; i < N; i++) {
      const one = buildBVH(tris.slice(i * 9, i * 9 + 9));
      const h = intersect(one, tris.slice(i * 9, i * 9 + 9), o[0], o[1], o[2], d[0], d[1], d[2], Infinity);
      if (h && h.t < best) best = h.t;
    }
    return best;
  };
  let same = 0;
  let met = 0;
  for (let k = 0; k < 60; k++) {
    const o = [-20, r() * 100, r() * 100];
    const d = [1, (r() - 0.5) * 0.4, (r() - 0.5) * 0.4];
    const h = intersect(bvh, tris, o[0], o[1], o[2], d[0], d[1], d[2], Infinity);
    const b = brute(o, d);
    if ((h ? h.t : Infinity) === b || (h && Math.abs(h.t - b) < 1e-5)) same++;
    if (h) met++;
  }
  check("BVH: the nearest hit is the one found by trying every triangle (60 rays)", same === 60, { same, met });
  check("…and most rays meet something", met > 20, met);

  // A 10 mm cube standing on the floor at the origin.
  const cube = (x0: number, y0: number, z0: number, s: number): number[] => {
    const v = (i: number) => [x0 + (i & 1 ? s : 0), y0 + (i & 2 ? s : 0), z0 + (i & 4 ? s : 0)];
    const faces = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
    const out: number[] = [];
    for (const [a, b, c, d] of faces) out.push(...v(a), ...v(b), ...v(c), ...v(a), ...v(c), ...v(d));
    return out;
  };
  const white: PTMat = { color: [0.8, 0.8, 0.8], metal: 0, rough: 0.6, trans: 0, glow: 0, coat: 0 };
  const glass: PTMat = { color: [1, 1, 1], metal: 0, rough: 0, trans: 1, glow: 0, coat: 0 };
  const sceneOf = (mat: PTMat, backdrop: [number, number, number] | null = [0.7, 0.7, 0.7]): PTScene => {
    const t = new Float32Array(cube(0, 0, 0, 10));
    return { tris: t, triMat: new Uint16Array(t.length / 9), mats: [mat], floorZ: 0, shadow: 0.5, backdrop, skyTop: [0.8, 0.8, 0.8], skyBottom: [0.3, 0.3, 0.3], sunDir: [0, 0, 1], sun: [2, 2, 2], sunSpread: 0.02, depth: 5 };
  };
  const s = sceneOf(white);
  const b = buildBVH(s.tris);
  const h = intersect(b, s.tris, 5, 5, 50, 0, 0, -1, Infinity);
  check("a ray straight down meets the cube's top at 40", !!h && near(h.t, 40, 1e-5), h);
  const avg = (o: [number, number, number], d: [number, number, number], scene: PTScene, n = 64) => {
    const bv = buildBVH(scene.tris);
    const rr = rng(3);
    const acc = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const c = radiance(scene, bv, o, d, rr, 1e-4);
      for (let k = 0; k < 4; k++) acc[k] += c[k];
    }
    return acc.map((x) => x / n);
  };
  // The floor seen from above, just beside the cube (under the sun straight up: in the light) and, from the side
  // under a low sun in the -X way (its shadow falls toward +X, 40 mm long), in the cube's shadow.
  const lit = avg([20, 5, 30], [0, 0, -1], s);
  const sLow = { ...s, sunDir: [-1, 0, 0.25].map((x, _, a) => x / Math.hypot(...a)) as [number, number, number] };
  const shaded = avg([30, 5, 30], [0, 0, -1], sLow);
  const open = avg([-5, 5, 30], [0, 0, -1], sLow);
  check("the floor in the open is the backdrop's colour (shadow catcher, sun up)", near(lit[0], 0.7, 0.05), lit);
  check("the floor behind the cube from a low sun is darker than in the open", shaded[0] < open[0] - 0.1, { shaded: shaded[0], open: open[0] });
  check("a ray into the empty sky shows the backdrop", near(avg([0, 0, 50], [1, 0, 0], s, 4)[0], 0.7, 1e-9));
  const top = avg([5, 5, 50], [0, 0, -1], s);
  check("the cube's top in the sun is bright (sun + sky on 0.8 white)", top[0] > 1, top);
  // Glass: a ray through the glass cube sideways comes out to the backdrop (mostly), not black.
  const g = avg([-20, 5, 5], [1, 0, 0], sceneOf(glass), 200);
  check("through glass: the backdrop seen, a little dimmed", g[0] > 0.3 && g[0] < 0.8, g);
  // Transparent backdrop: the empty sky has no alpha, the cube full.
  const tb = sceneOf(white, null);
  check("transparent: nothing behind is alpha 0, the cube 1", avg([0, 0, 50], [1, 0, 0], tb, 4)[3] === 0 && avg([5, 5, 50], [0, 0, -1], tb, 4)[3] === 1);
  // A small picture: the middle (the cube) differs from the corner (the backdrop), develops to bytes.
  const W = 24, H = 16;
  const sum = new Float32Array(W * H * 4);
  const cam = { pos: [5, -40, 25] as [number, number, number], fwd: [0, 0.894, -0.447] as [number, number, number], right: [1, 0, 0] as [number, number, number], up: [0, 0.447, 0.894] as [number, number, number], halfW: 0.45, halfH: 0.3, ortho: false };
  for (let k = 0; k < 8; k++) samplePass(s, b, cam, W, H, 100 + k, sum, 1e-4);
  const px = new Uint8ClampedArray(W * H * 4);
  develop(sum, 8, 1, px);
  const at = (x: number, y: number) => [...px.slice((y * W + x) * 4, (y * W + x) * 4 + 4)];
  check("the picture: every pixel opaque on a coloured backdrop", px.every((v, i) => i % 4 !== 3 || v === 255));
  check("the picture: the cube in the middle is not the backdrop in the corner", at(12, 8).join() !== at(0, 0).join(), { mid: at(12, 8), corner: at(0, 0) });
  check("tone curve: 0 → 0, high → 1, rising", aces(0) === 0 && aces(100) === 1 && aces(0.5) > aces(0.2));
  check("sRGB → linear: mid grey #808080 ≈ 0.216", near(linearOf("#808080")[0], 0.2158, 1e-3));
}

// ------------------------------------------------------------------ P14 WebAssembly importers
{
  const { readFileSync } = await import("node:fs");
  const { zipSync, strToU8 } = await import("fflate");
  const { checkImporter, convertWith } = await import("../src/io/wasmImport");
  const { parsePack } = await import("../src/io/addons");
  const wabt = await (await import("wabt")).default();
  const build = (src: string) => new Uint8Array(wabt.parseWat("m.wat", src).toBinary({}).buffer);
  const wasm = build(readFileSync("examples/addons/tri-importer/tri.wat", "utf8"));
  const kept = new Uint8Array(readFileSync("examples/addons/tri-importer/tri.wasm"));
  check("the example's tri.wasm is the build of its tri.wat", Buffer.from(kept).equals(Buffer.from(wasm)), { kept: kept.length, built: wasm.length });
  check("the example module passes the check", checkImporter(wasm) === null, checkImporter(wasm));
  // A tetrahedron as raw triangles.
  const P = [[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 10]];
  const faces = [[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]];
  const tri = new Float32Array(faces.flatMap((f) => f.flatMap((i) => P[i])));
  const stl = convertWith(wasm, new Uint8Array(tri.buffer));
  const dv = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
  check("the STL: 84 + 4 × 50 bytes, 4 triangles", stl.length === 284 && dv.getUint32(80, true) === 4, { len: stl.length });
  check("…its first triangle's corners as given (after the 12 bytes of normal)", [0, 1, 2, 3, 4, 5, 6, 7, 8].every((k) => dv.getFloat32(84 + 12 + k * 4, true) === tri[k]));
  check("…the last triangle's last corner", dv.getFloat32(84 + 3 * 50 + 12 + 8 * 4, true) === 10);
  let bad = "";
  try {
    convertWith(wasm, new Uint8Array(35));
  } catch (e) {
    bad = (e as Error).message;
  }
  check("a file not of whole triangles: the importer says it can't read it", /could not read/.test(bad), bad);
  const asks = build(`(module (import "env" "fetch" (func $f)) (memory (export "memory") 1) (func (export "alloc") (param i32) (result i32) i32.const 0) (func (export "convert") (param i32 i32) (result i32) i32.const 0))`);
  check("a module asking the app for something is refused", /may not ask/.test(checkImporter(asks) ?? ""), checkImporter(asks));
  const lacks = build(`(module (memory (export "memory") 1) (func (export "alloc") (param i32) (result i32) i32.const 0))`);
  check("a module without convert is refused", /no convert/.test(checkImporter(lacks) ?? ""), checkImporter(lacks));
  const liar = build(`(module (memory (export "memory") 1) (func (export "alloc") (param i32) (result i32) i32.const 64) (func (export "convert") (param i32 i32) (result i32) (i32.store (i32.const 128) (i32.const 999999)) i32.const 128))`);
  let out = "";
  try {
    convertWith(liar, new Uint8Array(8));
  } catch (e) {
    out = (e as Error).message;
  }
  check("an answer longer than its memory is refused", /outside its memory/.test(out), out);
  check("not WebAssembly at all is refused", /not a WebAssembly module/.test(checkImporter(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])) ?? ""));
  const zip = zipSync({ "pack.json": new Uint8Array(readFileSync("examples/addons/tri-importer/pack.json")), "tri.wasm": kept });
  const pack = await parsePack("tri.zip", zip);
  check("the example pack: one importer for .tri giving STL", pack.importers?.length === 1 && pack.importers[0].ext.join() === "tri" && pack.importers[0].gives === "stl", pack.importers?.map((i) => ({ ...i, wasm: i.wasm.length })));
  let own = "";
  try {
    await parsePack("x.zip", zipSync({ "pack.json": strToU8(JSON.stringify({ name: "X", importers: [{ name: "Mine", ext: "stl", gives: "stl", wasm: "tri.wasm" }] })), "tri.wasm": kept }));
  } catch (e) {
    own = (e as Error).message;
  }
  check("a pack may not take over a kind the app reads itself", /reads \.stl itself/.test(own), own);
}

done();
