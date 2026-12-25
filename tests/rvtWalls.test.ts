// Run: npx tsx tests/rvtWalls.test.ts
// .rvt, 26.12: walls of an edited profile, joints of three walls, curtain wall mullions (corner ones, uneven ones, ends
// in a mitre or against a border one, a bent one) and rails with rounded corners. The file (tests/fixtures/cad/walls.rvt)
// is our own, written by wasm/f3d's fixture example (testfile::building::walls says what is in it); the rules of joints,
// mullions and rails are those the reader's authors checked on real projects (wasm/f3d/crates/rvt/README.md). Volumes
// and boxes are checked against what the sizes give by hand.
import { readFileSync } from "node:fs";
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { readCad } from "../src/kernel/f3dBuild";
import { bodyHealth } from "../src/kernel/engine";
import { stlOfTriangles } from "../src/io/moreFormats";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const wasm = readFileSync("src/io/f3d/sg_cad.wasm");
const read = (f: string) => readCad(new Uint8Array(readFileSync(`tests/fixtures/cad/${f}`)), f, wasm);
const FT = 304.8;
const vol = (t: Float32Array) => { let v = 0; for (let i = 0; i < t.length; i += 9) v += (t[i] * (t[i + 4] * t[i + 8] - t[i + 5] * t[i + 7]) - t[i + 1] * (t[i + 3] * t[i + 8] - t[i + 5] * t[i + 6]) + t[i + 2] * (t[i + 3] * t[i + 7] - t[i + 4] * t[i + 6])) / 6; return v / FT ** 3; };
const box = (t: Float32Array) => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < t.length; i++) { b[i % 3] = Math.min(b[i % 3], t[i] / FT); b[3 + (i % 3)] = Math.max(b[3 + (i % 3)], t[i] / FT); } return b; };
/** Every edge used as often one way as the other: closed. (Points to 0.02 mm.) */
const closed = (t: Float32Array) => {
  const ids = new Map<string, number>();
  const at = (i: number) => {
    const q = [t[i], t[i + 1], t[i + 2]].map((v) => Math.round(v / 0.02));
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const n = ids.get(`${q[0] + a},${q[1] + b},${q[2] + c}`); if (n !== undefined) return n; }
    ids.set(q.join(","), ids.size);
    return ids.size - 1;
  };
  const e = new Map<string, number>();
  for (let i = 0; i < t.length; i += 9) { const p = [at(i), at(i + 3), at(i + 6)]; for (let j = 0; j < 3; j++) { const [a, b] = [p[j], p[(j + 1) % 3]]; if (a !== b) { const k = a < b ? `${a}|${b}` : `${b}|${a}`; e.set(k, (e.get(k) ?? 0) + (a < b ? 1 : -1)); } } }
  return [...e.values()].every((n) => n === 0);
};
const w = await read("walls.rvt");
const by = (id: number) => w.meshes.find((m) => m.name.endsWith(`:${id}`))?.triangles;
/** An element's volume (ft³, to `tol` of it) and box (ft, to 0.002; null: not checked), closed and facing out. */
const is = (what: string, id: number, volume: number, bounds: (number | null)[], tol = 1e-4) => {
  const t = by(id);
  const [v, b] = t ? [vol(t), box(t)] : [NaN, []];
  check(`${what}: ${v.toFixed(5)} ft³ of ${volume.toFixed(5)}`, !!t && Math.abs(v - volume) <= tol * volume && bounds.every((x, i) => x === null || Math.abs(b[i] - x) < 2e-3) && closed(t), `${b.map((x) => x.toFixed(4)).join(" ")} closed ${t && closed(t)} | ${w.notes.join(" | ")}`);
};

// A wall of an edited profile: a gable 10 ft long, 8 ft at its ends and 12 in the middle, less a 2 × 2 ft hole: 96 ft² ×
// 0.5. In a butt at its start, listed first: on to the other wall's far face, 0.25 ft of its end's 8 ft more.
is("an edited profile: a gable with a hole, on to the far face of the wall it meets", 200, 49, [-0.25, -40.25, 0, 10, -39.75, 12]);
is("…the other wall stops at its near face", 201, 5.75 * 5, [-0.25, -46, 0, 0.25, -40.25, 10]);
const gable = by(200)!;
const has = (t: Float32Array, p: (number | null)[]) => { for (let i = 0; i < t.length; i += 3) if (p.every((x, k) => x === null || Math.abs(t[i + k] / FT - x) < 1e-3)) return true; return false; };
check("…its hole's corners where the profile has them, its ridge and eaves too", [[2, null, 3], [4, null, 3], [2, null, 5], [4, null, 5], [5, null, 12], [10, null, 8]].every((p) => has(gable, p)));

// Three walls at a joint in a butt, the second in line with the first: the first stays at the joint, the second ends
// there, the third stops at the first one's near face.
is("a T of three walls: the first stays at the joint", 210, 50, [30, -40.25, 0, 40, -39.75, 10]);
is("…the one in line with it ends there too", 211, 50, [40, -40.25, 0, 50, -39.75, 10]);
is("…the third stops at their side", 212, 5.75 * 5, [39.75, -39.75, 0, 40.25, -34, 10]);
// Three in a mitre, 120° apart: each loses the two slopes of its pointed end, 0.25² / √3 ft² in all.
const pointed = (10 * 0.5 - 0.0625 / Math.sqrt(3)) * 10;
is("three walls 120° apart in a mitre: pointed at the joint", 220, pointed, [70, -40.25, 0, 80, -39.75, 10]);
for (const id of [221, 222]) is(`…wall ${id} as well`, id, pointed, [null, null, 0, null, null, 10]);

// Round walls (0.5 ft thick, 10 ft high, a quarter of 10 ft round) at joints, by the straight walls' rules. (Their
// round faces come in flat strips of 5° or less: up to 0.13 % less than the round ones, more where they bulge out.)
{
  const quarter = (Math.PI / 2) * 10 * 0.5 * 10;
  const x = Math.sqrt(9.75 ** 2 - 0.25 ** 2), X = Math.sqrt(10.25 ** 2 - 0.25 ** 2);
  const strip = 0.25 * 0.5 * 10; // (what a butt takes of the round wall: from the other's middle to its face)
  is("a round wall listed second: it stops at the near face of the straight one", 260, quarter - strip, [null, -89.75, 0, X, -79.75, 10], 2e-3);
  is("…the straight one runs on through it to its far face", 261, (20 - x) * 0.5 * 10, [x, -90.25, 0, 20, -89.75, 10]);
  is("a straight wall that ends on a round one's side: at that side", 264, (20 - X) * 0.5 * 10, [null, null, 0, null, null, 10]);
  const mitre = (60 - 40 - (x + X) / 2) * 0.5 * 10;
  is("a mitre of a round wall and a straight one: the straight one from where the outer faces meet to where the inner do", 263, mitre, [40 + x, -90.25, 0, 60, -89.75, 10]);
  is("…the round one the rest of the corner", 262, quarter - strip + (20 - x) * 5 - mitre, [null, -90.25, 0, 40 + X, -79.75, 10], 2e-3);
  // Two round ones: 265 (round (80, -90)) on to the far face of 266 (round (90, -80)), which stops at its near one.
  is("two round walls: the first on to the second's far face", 265, quarter + strip, [80, -90.25 + 0.003, 0, 90 + X - 10, -79.75, 10], 2e-3);
  is("…the second stops at the first one's near face", 266, quarter - strip, [90 + X - 10, -80 - X, 0, 100.25, -80, 10], 2e-3);
}

// Mullions
is("two mullions in a mitre: the lower to the outer corner", 230, 0.32, [0, -60.1, -0.1, 4.1, -59.7, 0.1]);
is("…the upright one too", 231, 0.24, [3.9, -60.1, -0.1, 4.1, -59.7, 3]);
// (Its sections every 5° are exact, straight between them: sin 5° / 5° of the whole ring.)
const chord = Math.sin(Math.PI / 36) / (Math.PI / 36);
is("a mullion bent to a quarter circle of 2 ft, its ends square to the bend: 0.08 × π in steps of 5°", 234, 0.08 * Math.PI * chord, [10, -60.1, 0, 12.1, -59.7, 2.1]);
is("a mullion of uneven widths: 0.3 ft towards normal × path (down), 0.1 up", 236, 0.64, [20, -60.2, -0.3, 24, -59.8, 0.1]);
const T = 2.5 / 12, L = 5 / 12;
is("a corner mullion of two legs: an L about the path", 238, T * 2 * L * 6, [30 - 1.5 * T, -60 - 1.5 * T, 0, 30 + L - T, -60 + L - T, 6]);
is("a corner mullion of two depths: a rectangle about the path", 240, 0.9, [34.75, -60.15, 0, 35.25, -59.85, 6]);
is("a border mullion: inwards of its path, stopping at the right one's inner side, in a mitre with the left one", 242, (4 * 0.2 - 0.04 - 0.02) * 0.4, [40, -60.2, 0, 43.8, -59.8, 0.2]);
is("…the right one, nothing cut from it", 244, 0.24, [43.8, -60.2, 0, 44, -59.8, 3]);
is("…the left one in the mitre", 246, (3 * 0.2 - 0.02) * 0.4, [40, -60.2, 0, 40.2, -59.8, 3]);

// Rails, 0.2 × 0.1 ft, their corners rounded by 0.5 ft: the area times the middle's length (its arcs as chords of 5°).
const r = 0.5, tan = Math.tan(Math.PI / 8);
is("a rail with rounded corners: one in plan, one up; its sloped end plumb", 253, 0.02 * (4 + 4 + 3 * Math.SQRT2 - 2 * r + (r * Math.PI) / 2 - 2 * r * tan + (r * Math.PI) / 4), [50, -60.1, 2.95, 54.1, -53, 6 + 0.05 * Math.SQRT2], 2e-4);
check("…the corner itself is gone: nothing of it past the arc", !has(by(253)!, [54.1, -60.1, null]));
const plan = (r * Math.PI) / 2, rise = 2 * r * 0.5;
is("a rail that turns and rises at once: round in plan, rising evenly", 257, 0.02 * (7 * Math.sqrt(1.25) + Math.hypot(plan, rise)), [60, -60.1, null, 64.1, -56, null], 5e-4);
// Round mullions: the radius is not among the sizes read, the box the file stores says it (straight ones, in 72 flats:
// 0.13 % less than round); one whose box is no round bar's is left out and said. Rails of a round curtain wall: flat,
// their thickness along the radius - 0.2 ft high, from 9.9 to 10.3 ft; left out where the box says otherwise.
{
  const bar = (len: number) => Math.PI * 0.01 * len;
  is("a round mullion upright, set off its path", 270, bar(5.5), [69.9, -60.05, 0, 70.1, -59.85, 5.5], 2e-3);
  is("…and one leaning", 272, bar(5), [74.92, -60.1, -0.06, 78.08, -59.9, 4.06], 2e-3);
  is("a rail of a round curtain wall: bent with it, its thickness along the radius", 276, (Math.PI / 4) * (10.3 ** 2 - 9.9 ** 2) * 0.2, [90, -60, -0.1, 100.3, -49.7, 0.1], 2e-3);
  check("…those whose box says otherwise left out, said", !by(274) && !by(278) && w.notes.some((n) => /^mullion 274: a round one whose box/.test(n)) && w.notes.some((n) => /^mullion 278: one bent out/.test(n)), w.notes);
}
// (The file links another, linked.rvt, as all of ours of a building do: said - that note aside, and the two above.)
const said = w.notes.filter((n) => !n.startsWith("links to other .rvt files: ") && !/^mullion 27[48]:/.test(n));
check("nothing in the file left square or left out", !said.length, said.join(" | "));

// Put in the project as the app does: every element one sound body, one of two pieces (a fascia round a slab's two
// edges) too. (That one came in as a body of no volume.)
const c = await read("curved.rvt");
const steps = c.meshes.map((m, i) => {
  const flat = Array.from({ length: m.triangles.length / 9 }, (_, t) => [0, 1, 2].map((v) => [...m.triangles.slice(t * 9 + v * 3, t * 9 + v * 3 + 3)])) as Parameters<typeof stlOfTriangles>[0];
  return { id: `import-${i}`, name: m.name, type: "import", format: "stl", fileName: m.name, data: Buffer.from(stlOfTriangles(flat)).toString("base64"), round: true } as unknown as Feature;
});
const health = await bodyHealth(steps);
const off = health.filter((h, i) => { const v = vol(c.meshes[i].triangles); return !h.healthy || Math.abs(h.volume / FT ** 3 - v) > 2e-3 * v; });
check(`curved.rvt: ${health.length} elements, ${health.length - off.length} of them one sound body of the mesh's volume`, health.length === c.meshes.length && !off.length, off.map((h) => `${h.name} ${h.volume / FT ** 3}`).join(" | "));
const fascia = c.meshes.findIndex((m) => m.name.endsWith(":87"));
check("…the fascia of two pieces: 9.2 ft³, two solids in one body", Math.abs((health[fascia]?.volume ?? 0) / FT ** 3 - 9.2) < 1e-3 && health[fascia]?.solids === 2, JSON.stringify(health[fascia]));
const spiral = c.meshes.findIndex((m) => m.name.endsWith(":50"));
check("…the wall round half a circle with a door in it: round faces, not strips", health[spiral].faces < 40, String(health[spiral].faces));
done();
