// Run: npx tsx tests/threadflats.test.ts
//
// A thread on a round face that is not a whole ring (a stem with two flats along part of it) takes away about the
// face's share of a whole ring's groove: what the same stem without its flats loses, times the face's area over the
// area of the whole ring. (One came out with a third of its groove, and was taken as made.)
import { after, check, done, volume, bodies, health } from "./kit";
import type { Feature } from "../src/doc/types";

const stem = (gen: number): Feature[] =>
  [
    { id: "s_stem", name: "Stem profile", type: "sketch", plane: { origin: [0, 0, 0], normal: [0, -1, 0], xDir: [1, 0, 0] }, entities: [{ id: "p", kind: "polyline", closed: true, points: [[0, 13], [4.9, 13], [4.9, 36], [4, 36], [4, 48], [0, 48]] }] },
    { id: "stem", name: "Stem", type: "revolve", source: { kind: "profile", sketch: "s_stem", regions: [{ c: [2.315588052271313, 29.727131300560057], a: 160.7, k: ["p"], s: [3] }] }, axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 360, mode: "new" },
    { id: "s_tang", name: "Tang sketch", type: "sketch", plane: { origin: [0, 0, 9.2], normal: [0, 0, 1], xDir: [1, 0, 0] }, entities: [{ id: "r", kind: "rect", center: [0, 0], w: 3.8, h: 13, rotation: 0 }] },
    { id: "tang", name: "Tang", type: "extrude", source: { kind: "profile", sketch: "s_tang", regions: [{ c: [0, 0], a: 49.4, k: ["r"], s: [2] }] }, distance: 3.9, mode: "join", target: "stem" },
    { id: "s_flats", name: "Stem flats sketch", type: "sketch", plane: { origin: [0, 0, 36], normal: [0, 0, 1], xDir: [1, 0, 0] }, entities: [{ id: "a", kind: "rect", center: [8, 0], w: 10, h: 20, rotation: 0 }, { id: "b", kind: "rect", center: [-8, 0], w: 10, h: 20, rotation: 0 }] },
    { id: "flats", name: "Stem flats", type: "extrude", source: { kind: "profile", sketch: "s_flats", regions: [{ c: [8, 0], a: 200, k: ["a"], s: [2] }, { c: [-8, 0], a: 200, k: ["b"], s: [2] }] }, distance: 5, mode: "cut", target: "stem" },
    { id: "turn", name: "Turn", type: "transform", bodies: ["stem"], copy: false, op: { kind: "move", translate: [0, 0, 0], rotate: { origin: [0, 0, 0], axis: [0, 0, 1], angle: -90 } } },
  ].map((f) => ({ ...f, gen })) as unknown as Feature[];

/** What a thread on the stem's round face takes away, and the face's share of a whole ring. */
async function threaded(fs: Feature[], gen: number) {
  const { r } = await after(fs);
  const before = volume(bodies().get("stem"));
  const wall = r.bodies.find((b) => b.id === "stem")!.faces.find((f) => f.type === "CYLINDRE" && Math.abs(f.center[2] - 42) < 2)!;
  const T = { id: "T", name: "Thread", type: "thread", face: { body: "stem", center: wall.center, normal: wall.normal, area: wall.area }, pitch: 1.25, round: { r: 4, hole: false }, gen } as unknown as Feature;
  const { errors } = await after([...fs, T]);
  const s = bodies().get("stem")!;
  return { removed: before - volume(s), share: wall.area / (2 * Math.PI * 4 * 12), errors, sound: health(s).healthy };
}

for (const gen of [8]) {
  const fs = stem(gen);
  // The same stem without its flats: the whole ring's groove.
  const ring = await threaded(fs.filter((f) => f.id !== "flats"), gen);
  const flat = await threaded(fs, gen);
  const want = ring.removed * flat.share;
  check(`an M8 thread along a stem with two flats: the face's share of a whole ring's groove taken (${want.toFixed(0)} mm³)`, !flat.errors.length && flat.sound && flat.removed > want * 0.9 && flat.removed < want * 1.1, { ring, flat });
}
done();
