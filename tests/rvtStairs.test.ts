// Run: npx tsx tests/rvtStairs.test.ts
// .rvt, 26.12: stairs built from their types' treads, risers and nosings, landings that are their run's treads, a spiral
// run of open risers, and what a stair repeated up the storeys carries with it; wall sweeps joined with each other and
// a slab edge's side. The file (tests/fixtures/cad/stairs.rvt)
// is our own, written by wasm/f3d's fixture example (testfile::building::stairs_file says what is in it); the rules are
// those the reader's authors checked on real projects (wasm/f3d/crates/rvt/README.md). Volumes and boxes are checked
// against what the sizes give by hand.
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
const r = await read("stairs.rvt");
const mesh = (level: string, id: number) => r.meshes.find((m) => m.name.startsWith(`${level} / `) && m.name.endsWith(`:${id}`))?.triangles;
/** An element's volume (ft³, to `tol` of it) and box (ft, to 0.002), closed and facing out. */
const is = (what: string, id: number, volume: number, bounds: number[], level = "Ground", tol = 1e-4) => {
  const t = mesh(level, id);
  const [v, b] = t ? [vol(t), box(t)] : [NaN, []];
  check(`${what}: ${v.toFixed(5)} ft³ of ${volume.toFixed(5)}`, !!t && Math.abs(v - volume) <= tol * volume && bounds.every((x, i) => Math.abs(b[i] - x) < 2e-3) && closed(t), `${b.map((x) => x.toFixed(4)).join(" ")} closed ${t && closed(t)} | ${r.notes.join(" | ")}`);
};

// Treads 0.9 ft deep and 0.15 thick, nosing 0.1; risers 0.6 high, 0.08 thick, leaning from 0.1 behind their tread's front
// up to it (so 0.08·√(1 + 1/36) along the run) and standing on the tread below, which reaches under them to their back.
// Each tread 0.9 + 0.1 + that long, both its ends leaning alike; each riser 0.45 high, under the next tread.
const lean = 0.1 / 0.6, along = 0.08 * Math.hypot(1, lean);
const slanted = (4 * 0.15 * (1 + along) + 5 * 0.45 * along) * 3;
const back = 0.1 + along + lean * 0.15;
is("a run of treads on leaning risers", 304, slanted, [0, -40, 0, 3.6 + back, -37, 2.85]);
is("…the one back from the landing the same", 306, slanted, [-back, -37, 3, 3.6, -34, 5.85]);
// The landing: 3 × 6 ft of the runs' tread; where the first run arrives its edge leans as a tread's front, where the
// second leaves it, it reaches on under that run's first riser to its back.
is("their landing: the runs' own tread, on under the riser of the run that leaves it", 305, 0.15 * (18 - 3 * lean * 0.075 + 3 * (0.1 + along + lean * 0.075)), [3.6 - back, -40, 2.85, 6.6, -34, 3]);

// Repeated on the upper level, 10 ft up, with all that belongs to it: its rail and the rail's support too.
is("…on the storey above again: the run", 304, slanted, [0, -40, 10, 3.6 + back, -37, 12.85], "Upper");
is("…the rail of its railing", 341, 0.08, [0, -40.6, 12.95, 4, -40.4, 13.05], "Upper");
is("…and the support of that rail", 345, 0.04, [0.9, -40.6, 12, 1.1, -40.4, 13], "Upper");
check("…five elements repeated, those of the other stairs not", r.counts["repeated up the storeys"] === 5 && [313, 323, 334, 335].every((id) => mesh("Ground", id) && !mesh("Upper", id)), JSON.stringify(r.counts));
check("a support its rail does not list (an earlier layout's) is left out, counted", !r.meshes.some((m) => m.name.endsWith(":346")) && r.counts["supports of an earlier layout"] === 1, JSON.stringify(r.counts));

// Monolithic, leaning risers too: steps 0.6 high, each riser's middle 0.05 behind its front, down to a line 0.5 ft
// (square to it) under the one through the risers' bases, from the floor to the back of the last tread at 3.7.
const pitch = 2 / 3, down = 0.5 * Math.hypot(1, pitch), foot = 0.1 + down / pitch;
is("a monolithic run with nosings", 313, 3 * (0.6 * [0, 1, 2, 3].reduce((a, k) => a + 3.65 - 0.9 * k, 0) - ((3.7 - foot) * (pitch * 3.6 - down)) / 2), [10, -40, 0, 13.7, -37, 2.4]);

// A spiral of open risers: treads of 30° between 1 and 4 ft, on past the next riser line by 0.1 ft all along it
// (∫ r·asin(0.1 / r) dr); its arcs in chords of 5° (sin 5° / 5°).
const d5 = (5 * Math.PI) / 180;
let past = 0;
for (let i = 0; i < 3000; i++) { const x = 1 + (i + 0.5) / 1000; past += (x * Math.asin(0.1 / x)) / 1000; }
is("a spiral run of open risers: each tread on to a line parallel to the next riser", 323, 6 * 0.15 * (((Math.PI / 6) * 7.5 * Math.sin(d5)) / d5 + past), [16, -40.1, 0.45, 24, -36, 3.6], "Ground", 3e-4);
{
  // (The first tread's back edge at both radii 0.1 ft off the riser line at 30°.)
  const t = mesh("Ground", 323)!, off: number[] = [];
  for (let i = 0; i < t.length; i += 3) if (Math.abs(t[i + 2] / FT - 0.6) < 1e-3) { const [x, y] = [t[i] / FT - 20, t[i + 1] / FT + 40]; off.push(y * Math.cos(Math.PI / 6) - x * Math.sin(Math.PI / 6)); }
  check(`…0.1 ft off it at the inside as at the outside`, Math.abs(Math.max(...off) - 0.1) < 1e-3 && off.filter((o) => Math.abs(o - 0.1) < 1e-3).length >= 4, off.map((o) => o.toFixed(3)).join(" "));
}

// Upright risers down behind the treads, the first behind the landing the run leaves; five treads, the last at the top; a
// nosing profile: the treads' first 0.1 ft with a bevel of 0.05 off its upper edge.
is("a run with a nosing profile and a tread at its top, its first riser down behind the landing", 334, 3 * (4 * 0.15 + 0.9 * 0.15 - (5 * 0.05 ** 2) / 2 + 5 * 0.6 * 0.08), [30, -40, 0.85, 34.5, -37, 4]);
// Treads alone, that profile along their fronts and both sides (0.1 ft out past the run's 3 ft): each 1 ft deep, 3.2
// wide over its lower 0.1 ft, the bevel round three sides above (∫ (1 - u)(3.2 - 2u) du to 0.05).
is("a run of open treads, the nosing profile along their fronts and sides", 373, 4 * (0.32 + 0.16 - 0.0065 + (2 * 0.05 ** 3) / 3), [40, -40.1, 0.45, 43.7, -36.9, 2.4]);
is("…the landing on to that riser's front", 335, 0.15 * 3 * 3.1, [27, -40, 0.85, 30.1, -37, 1]);
{
  const t = mesh("Ground", 334)!;
  const has = (x: number, z: number) => { for (let i = 0; i < t.length; i += 3) if (Math.abs(t[i] / FT - x) < 1e-3 && Math.abs(t[i + 2] / FT - z) < 1e-3) return true; return false; };
  check("…its bevel on every tread", [0, 1, 2, 3, 4].every((k) => has(30 + 0.9 * k, 1 + 0.6 * (k + 1) - 0.05) && has(30.05 + 0.9 * k, 1 + 0.6 * (k + 1)) && !has(30 + 0.9 * k, 1 + 0.6 * (k + 1))));
}

// Wall sweeps joined with each other: both cut on the plane halfway between them. The profile (0.3 × 0.2 ft) inside the
// corner, its middle 0.15 ft from the path: 3.85 ft of it each.
const sweep = (id: number) => r.meshes.find((m) => m.name.endsWith(`WallSweep-${id}`))?.triangles;
for (const [id, bounds] of [[350, [40, -40, 3, 44, -39.7, 3.2]], [351, [43.7, -40, 3, 44, -36, 3.2]]] as [number, number[]][]) {
  const t = sweep(id), b = t ? box(t) : [];
  check(`a wall sweep joined with another, in a mitre: ${t && vol(t).toFixed(5)} ft³ of 0.231`, !!t && Math.abs(vol(t) - 0.231) < 2e-5 && closed(t) && bounds.every((x, i) => Math.abs(b[i] - x) < 2e-3), b.map((x) => x.toFixed(3)).join(" "));
}
// A slab edge whose box lies to the right of its path: its profile there, not to the left.
is("a slab edge on the side its box is", 354, 0.24, [50, -40.3, 1, 54, -40, 1.2]);
// (But that the file links another, linked.rvt, as all of ours of a building do.)
const said = r.notes.filter((n) => !n.startsWith("links to other .rvt files: "));
check("nothing said against any of them", !said.length, said.join(" | "));

// Put in the project as the app does: every element one sound body of the volume its mesh has.
const steps = r.meshes.map((m, i) => {
  const flat = Array.from({ length: m.triangles.length / 9 }, (_, t) => [0, 1, 2].map((v) => [...m.triangles.slice(t * 9 + v * 3, t * 9 + v * 3 + 3)])) as Parameters<typeof stlOfTriangles>[0];
  return { id: `import-${i}`, name: m.name, type: "import", format: "stl", fileName: m.name, data: Buffer.from(stlOfTriangles(flat)).toString("base64"), round: true } as unknown as Feature;
});
const health = await bodyHealth(steps);
const off = health.filter((h, i) => { const v = vol(r.meshes[i].triangles); return !h.healthy || Math.abs(h.volume / FT ** 3 - v) > 2e-3 * v; });
check(`${health.length} elements, ${health.length - off.length} of them one sound body of the mesh's volume`, health.length === r.meshes.length && !off.length, off.map((h) => `${h.name} ${h.volume / FT ** 3}`).join(" | "));
const spiral = health[r.meshes.findIndex((m) => m.name.endsWith(":323"))];
check("…the spiral run's six treads: six solids in one body", spiral?.solids === 6, JSON.stringify(spiral));
done();
