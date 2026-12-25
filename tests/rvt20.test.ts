// Run: npx tsx tests/rvt20.test.ts
// Etap 20: .rvt / .rfa. Our own small files (tests/fixtures/cad, written by wasm/f3d's fixture example from the MIT
// reader's own test writers) read by the second WebAssembly module (sg_cad.wasm): a project with an element whose
// record saves a mesh (a pyramid), a family, a building (two levels, two walls of a brick type with a coloured
// material, a floor with a hole, a chair known only by its box) and the house (a third wall, a roof, a door, a
// window besides). Each element comes as a mesh in mm, named `level / Family:Type:id`; volumes, boxes, colours,
// closedness and what was left out are checked against what the files hold.
import { readFileSync } from "node:fs";
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { readCad } from "../src/kernel/f3dBuild";
import { CAD_EXTS, PICK, cadRefusal } from "../src/io/insert";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const wasm = readFileSync("src/io/f3d/sg_cad.wasm");
const readBytes = (bytes: Uint8Array, f: string) => readCad(bytes, f, wasm);
const read = (f: string) => readBytes(new Uint8Array(readFileSync(`tests/fixtures/cad/${f}`)), f);
const FT = 304.8;
const near = (a: number, b: number, e = 1e-3) => Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
const vol = (t: Float32Array) => { let v = 0; for (let i = 0; i < t.length; i += 9) v += (t[i] * (t[i + 4] * t[i + 8] - t[i + 5] * t[i + 7]) - t[i + 1] * (t[i + 3] * t[i + 8] - t[i + 5] * t[i + 6]) + t[i + 2] * (t[i + 3] * t[i + 7] - t[i + 4] * t[i + 6])) / 6; return v; };
const box = (t: Float32Array) => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < t.length; i++) { b[i % 3] = Math.min(b[i % 3], t[i]); b[3 + (i % 3)] = Math.max(b[3 + (i % 3)], t[i]); } return b; };
const boxIs = (b: number[], want: number[]) => b.every((v, i) => Math.abs(v - want[i]) < 0.5);
/** Every edge used once each way: a closed mesh, turned one way. */
const closed = (t: Float32Array) => {
  const k = (i: number) => `${t[i].toFixed(2)},${t[i + 1].toFixed(2)},${t[i + 2].toFixed(2)}`;
  const e = new Map<string, number>();
  for (let i = 0; i < t.length; i += 9) for (let j = 0; j < 3; j++) { const a = k(i + j * 3), b = k(i + ((j + 1) % 3) * 3); e.set(`${a}|${b}`, (e.get(`${a}|${b}`) ?? 0) + 1); }
  for (const [ab, n] of e) { const [a, b] = ab.split("|"); if (n !== 1 || e.get(`${b}|${a}`) !== 1) return false; }
  return true;
};
type R = Awaited<ReturnType<typeof read>>;
const show = (r: R) => JSON.stringify({ meshes: r.meshes.map((m) => ({ n: m.name, t: m.triangles.length / 9, v: Math.round(vol(m.triangles)), box: box(m.triangles).map(Math.round), c: m.colour })), notes: r.notes, counts: r.counts });

check(".rvt, .rfa and their templates are taken (insert, open)", ["rvt", "rfa", "rte", "rft"].every((e) => CAD_EXTS.includes(e) && PICK.includes(`.${e}`)));
const openable = /OPENABLE = (\/.+\/i);/.exec(readFileSync("src/ui/openFiles.ts", "utf8"))![1];
check("…and open from the file list", ["a.rvt", "b.RFA"].every((n) => new RegExp(openable.slice(1, -2), "i").test(n)), openable);

// The project with a saved mesh
const small = await read("small.rvt");
check("small.rvt: one element, the pyramid its record saves (4 ft square base, 1 ft high)", small.meshes.length === 1 && small.meshes[0].triangles.length / 9 === 4 && boxIs(box(small.meshes[0].triangles), [0, 0, 0, 4 * FT, 4 * FT, FT]), show(small));
check("…on its level, named Ground / SiteSurface-32", small.meshes[0]?.name === "Ground / SiteSurface-32", show(small));
check("…its volume (base² · h / 3) - a pyramid without a base face is open, so its sides only: what the record holds", near(Math.abs(vol(small.meshes[0].triangles)), (4 * FT) ** 2 * FT / 3), show(small));
check("…types, records without data and non-building elements left out and counted", small.counts.types === 2 && small.counts["not a building element"] === 3 && small.counts.levels === 2, show(small));
check("…no bodies (a building comes as meshes)", small.bodies.length === 0);

// The family: nothing it keeps a shape of
const fam = await read("small.rfa");
check("small.rfa: no element with a shape - said why", fam.meshes.length === 0 && fam.notes.some((n) => n.startsWith("no element with a shape")), show(fam));
check("…which reads as its own reason", cadRefusal(fam.notes).startsWith("it has no building element"), cadRefusal(fam.notes));

// The building
const b = await read("building.rvt");
const by = (r: R, id: number) => r.meshes.find((m) => m.name.endsWith(`:${id}`));
check("building.rvt: three elements - two walls and the floor", b.meshes.length === 3 && b.counts["built from their parameters"] === 3, show(b));
const wa = by(b, 30), wb = by(b, 31), fl = by(b, 32);
// (26.12, adapted on purpose: the corner is now joined as the file says - a butt, wall 30 listed first runs on to wall
// 31's far face (x −0.25), wall 31 stops at wall 30's near face (y 0.25). Both were cut square at the corner's point
// before, leaving a notch outside and an overlap inside; together they still hold 20 · 0.5 · 10 + 12 · 0.5 · 10.)
check("…wall 30: 20 ft along x, 6 in thick about its line, 10 ft high, running on past the corner to wall 31's far face", !!wa && boxIs(box(wa.triangles), [-0.25 * FT, -0.25 * FT, 0, 20 * FT, 0.25 * FT, 10 * FT]) && near(vol(wa.triangles), 20.25 * 0.5 * 10 * FT ** 3), show(b));
check("…wall 31: 12 ft along y, stopping at wall 30's near face", !!wb && boxIs(box(wb.triangles), [-0.25 * FT, 0.25 * FT, 0, 0.25 * FT, 12 * FT, 10 * FT]) && near(vol(wb.triangles), 11.75 * 0.5 * 10 * FT ** 3), show(b));
check("…the two together as much as before (no overlap, no notch)", !!wa && !!wb && near(vol(wa.triangles) + vol(wb.triangles), (20 + 12) * 0.5 * 10 * FT ** 3), show(b));
check("…the floor: 20 × 12 ft, 6 in down from its top, less its hole", !!fl && boxIs(box(fl.triangles), [0, 0, -0.5 * FT, 20 * FT, 12 * FT, 0]) && vol(fl.triangles) < 20 * 12 * 0.5 * FT ** 3 && vol(fl.triangles) > 0.9 * 20 * 12 * 0.5 * FT ** 3, show(b));
check("…walls and floor closed and facing out", [wa, wb, fl].every((m) => !!m && closed(m.triangles) && vol(m.triangles) > 0), show(b));
check("…on the ground level, named by family and type", [wa, wb, fl].every((m) => m!.name.startsWith("Ground / ")) && wa!.name === "Ground / Basic Wall:Brick 6:30", show(b));
check("…the brick material's colour", wa?.colour === "#c06030" && wb?.colour === "#c06030", show(b));
check("…the chair (only its box known) left out and counted", b.counts["only a box known (left out)"] === 1, show(b));

// The house
const h = await read("house.rvt");
// (Changed 24.12, on purpose: the gable wall is now cut under the roof and its door cut out, and the roof is built -
// before, the wall stood 10 ft high whole and the roof was left out.)
const gable = by(h, 45), roof = by(h, 44);
check("house.rvt: five elements - the third wall and the roof besides", h.meshes.length === 5 && !!gable && !!roof, show(h));
// The gable wall: 12 ft along y at x = 20, 6 in thick, up to the roof's lower surface 10 + min(y, 12 - y) / 2 (13 ft at
// the ridge), less the door 3 × 7 ft at y 1.5 to 4.5: (12·10 + 12·3/2 - 3·7) · 0.5 = 58.5 ft³.
// (To 1e-5: a mesh's points are kept as 32-bit numbers - as in STL - 0.0002 mm off at 6 m; over the wall's 26 m² of
// faces that is some 4000 mm³ of its 1.66 m³. Its corners themselves are checked below to 0.01 mm.)
check("…the gable wall up under the roof, less its door: 58.5 ft³", !!gable && near(vol(gable.triangles), 58.5 * FT ** 3, 1e-5), show(h));
check("…its box: 13 ft at the ridge", !!gable && boxIs(box(gable.triangles), [19.75 * FT, 0, 0, 20.25 * FT, 12 * FT, 13 * FT]), show(h));
check("…closed and facing out", !!gable && closed(gable.triangles) && vol(gable.triangles) > 0, show(h));
// The door's corners on the wall (its opening's edges): points at y 1.5 and 4.5 ft up to 7 ft.
const at = (t: Float32Array, y: number, z: number) => { for (let i = 0; i < t.length; i += 3) if (Math.abs(t[i + 1] - y * FT) < 0.01 && Math.abs(t[i + 2] - z * FT) < 0.01) return true; return false; };
check("…the door's opening: corners at y 1.5 and 4.5 ft, 7 ft up", !!gable && [[1.5, 0], [4.5, 0], [1.5, 7], [4.5, 7]].every(([y, z]) => at(gable.triangles, y, z)), show(h));
// The roof over [-1, 21] × [-1, 13]: two slopes rising 1 in 2 from the eaves to the ridge at y = 6, 0.5 ft thick square
// to them (√5/4 ft upright): 22 ft along, 14 ft across, √5/4 thick upright = 77√5 ft³.
check("…the roof: its footprint between its slopes, 77·√5 ft³", !!roof && near(vol(roof.triangles), 77 * Math.sqrt(5) * FT ** 3, 1e-5), show(h));
check("…from 9.5 ft at the eaves' edge to 13 ft + √5/4 at the ridge", !!roof && boxIs(box(roof.triangles), [-FT, -FT, 9.5 * FT, 21 * FT, 13 * FT, (13 + Math.sqrt(5) / 4) * FT]), show(h));
check("…on the upper level, named by family and type", roof?.name === "Upper / Basic Roof:Roof 6:44", show(h));
check("…the door's cut counted; the window's type has no cut - said, counted", h.counts["openings cut"] === 1 && h.notes.includes("insert 49 in wall 31: its type has neither cut loops nor void geometry"), show(h));
check("…door and window themselves (only their boxes known) left out and counted", h.counts["only a box known (left out)"] === 3, show(h));

// The curved house (25.12): the house with half a circle of wall besides (and a platform with a wall standing on it) - radius 10 ft round (10, 30), 6 in thick, 10 ft
// high - and the house's 3 × 7 ft door at its middle (10, 40), cutting along the radius there.
{
  const c = await read("curved.rvt");
  const arc = by(c, 50);
  // The ring's half: π/2 · (10.25² − 9.75²) · 10 = 50π ft³; less the door's wedge: its loop at x 8.5 … 11.5 on y = 40 seen
  // round the arc spans 2·atan(1.5 / 10) of it, cut along the radius through the wall, 7 ft up: Δθ/2 · 10 · 7.
  const dTheta = 2 * Math.atan(1.5 / 10);
  const want = (50 * Math.PI - (dTheta / 2) * 10 * 7) * FT ** 3;
  check(`curved.rvt: the curved wall less its door, ${(vol(arc?.triangles ?? new Float32Array()) / FT ** 3).toFixed(3)} ft³ of ${(want / FT ** 3).toFixed(3)} (within 0.5% - the arc in strips of 5°)`, !!arc && Math.abs(vol(arc.triangles) - want) < want * 5e-3, show(c));
  check("…closed and facing out", !!arc && closed(arc.triangles) && vol(arc.triangles) > 0, show(c));
  // No wall left where the door is: at (10, 40) no triangle crosses the doorway's middle, 3.5 ft up; above it, 8.5 ft up, wall.
  const crossing = (t: Float32Array, z: number) => { for (let i = 0; i < t.length; i += 9) { const zs = [t[i + 2], t[i + 5], t[i + 8]], xs = [t[i], t[i + 3], t[i + 6]]; if (Math.min(...zs) <= z * FT && Math.max(...zs) >= z * FT && Math.min(...xs) <= 10 * FT && Math.max(...xs) >= 10 * FT && Math.min(t[i + 1], t[i + 4], t[i + 7]) > 39 * FT) return true; } return false; };
  check("…an opening at the door (no wall 3.5 ft up at x 10), wall above it (8.5 ft up)", !!arc && !crossing(arc.triangles, 3.5) && crossing(arc.triangles, 8.5), show(c));
  check("…both doors' cuts and the window's void counted, nothing said of the curved wall", c.counts["openings cut"] === 3 && !c.notes.some((n) => /wall 50/.test(n)), show(c));
  // A straight wall 10 ft along x at y = 10, 10 ft high, half a foot thick, with a window whose type has only void
  // geometry - a box 3 ft wide, 3 to 6 ft up, 2 ft through: 50 - 3 · 3 · 0.5 = 45.5 ft³; and a niche whose void stops
  // inside the wall (0.2 of its 0.5 ft): not cut, said why.
  const voided = by(c, 54);
  check("…the window cut by its type's void geometry: 45.5 ft³", !!voided && near(vol(voided.triangles), 45.5 * FT ** 3, 1e-5), show(c));
  check("…closed and facing out, the window's corners at x 33.5 and 36.5 ft, 3 and 6 ft up", !!voided && closed(voided.triangles) && vol(voided.triangles) > 0 && [[33.5, 3], [36.5, 3], [33.5, 6], [36.5, 6]].every(([x, z]) => { const t = voided.triangles; for (let i = 0; i < t.length; i += 3) if (Math.abs(t[i] - x * FT) < 0.01 && Math.abs(t[i + 2] - z * FT) < 0.01) return true; return false; }), show(c));
  // An extrusion roof: a gable profile in the plane y = 0, x 50 to 60, eaves 10 ft up, ridge 12.5 (each slope 1 in 2,
  // L = √31.25 ft along), half a foot thick under it (square to it, mitred at the ridge), run 8 ft along y. Its end
  // section: t · (2L − t · tan(φ/2)), φ the turn at the ridge = 2·atan(1/2): 0.5 · (2√31.25 − 0.25) ft², × 8 ft.
  const xr = by(c, 59);
  const xrWant = 0.5 * (2 * Math.sqrt(31.25) - 0.5 * 0.5) * 8 * FT ** 3;
  check(`…the extrusion roof: ${(vol(xr?.triangles ?? new Float32Array()) / FT ** 3).toFixed(4)} ft³ of ${(xrWant / FT ** 3).toFixed(4)}`, !!xr && near(vol(xr.triangles), xrWant, 1e-5), show(c));
  // Its box: y 0 to 8 (the side its stored box lies on); its lowest points the eaves' under-corners, half a foot square
  // to the slope below them: 10 − 0.5 · cos(atan ½).
  const xrBox = xr ? box(xr.triangles) : [];
  check("…on the side its box lies (y 0 to 8), from the eaves' under-corner to the ridge, closed and facing out", !!xr && closed(xr.triangles) && vol(xr.triangles) > 0 && Math.abs(xrBox[1]) < 0.01 && Math.abs(xrBox[4] - 8 * FT) < 0.01 && Math.abs(xrBox[5] - 12.5 * FT) < 0.01 && Math.abs(xrBox[2] - (10 - 0.5 * Math.cos(Math.atan(0.5))) * FT) < 0.01, JSON.stringify(xrBox));
  check("…the niche's void, not through the wall, left and said", c.notes.includes("insert 58 in wall 54: its type's void geometry does not reach through the wall"), show(c));
  // A platform 10 × 5 ft, its top 2 ft up, and a wall along its middle from the ground level, its base attached to the
  // platform: standing on it, 2 to 10 ft - 10 · 0.5 · 8 = 40 ft³; the platform 10 · 5 · 0.5 = 25 ft³.
  const onIt = by(c, 53), platform = by(c, 52);
  check("…the wall with its base attached to the platform stands on it: 2 to 10 ft, 40 ft³", !!onIt && near(vol(onIt.triangles), 40 * FT ** 3, 1e-5) && boxIs(box(onIt.triangles), [30 * FT, 2.25 * FT, 2 * FT, 40 * FT, 2.75 * FT, 10 * FT]), show(c));
  // Joints (26.12): walls 60 and 61, both 10 ft from (70, 0), 61 at 60° from 60, in a mitre - each cut where the faces
  // meet, outside at x 70 − 0.375/sin 60° on y −0.25 and inside at x 70 + 0.375/sin 60° on y 0.25: each still its line's
  // length × width × height, 50 ft³. Wall 62 from wall 60's side at (75, 0) down to (75, −6): stops at its near face
  // (y −0.25), 5.75 · 0.5 · 10 = 28.75 ft³; wall 60 not cut by it.
  const g = by(c, 60), hw = by(c, 61), tw = by(c, 62);
  const k = 0.375 / Math.sin(Math.PI / 3);
  // (Within 5e-5: 23 m from the origin the file's single-precision corners are each up to 0.001 mm off, on faces of
  // about 5 m² - some 5 000 mm³; the corners themselves are checked to 0.01 mm.)
  const hasPoint = (t: Float32Array, x: number, y: number) => { for (let i = 0; i < t.length; i += 3) if (Math.abs(t[i] - x * FT) < 0.01 && Math.abs(t[i + 1] - y * FT) < 0.01) return true; return false; };
  check("…a mitre: walls 60 and 61 each 50 ft³, closed", [g, hw].every((m) => !!m && near(vol(m.triangles), 50 * FT ** 3, 5e-5) && closed(m.triangles)), show(c));
  check("…cut where their faces meet: outside (70 − 0.433, −0.25), inside (70 + 0.433, 0.25), on both walls", [g, hw].every((m) => !!m && hasPoint(m.triangles, 70 - k, -0.25) && hasPoint(m.triangles, 70 + k, 0.25)), show(c));
  check("…wall 62 ends on wall 60's side: y −6 to −0.25, 28.75 ft³", !!tw && near(vol(tw.triangles), 28.75 * FT ** 3, 5e-5) && boxIs(box(tw.triangles), [74.75 * FT, -6 * FT, 0, 75.25 * FT, -0.25 * FT, 10 * FT]), show(c));
  check("…nothing said of the joints", !c.notes.some((n) => /wall 6[012]/.test(n)), show(c));
  // Stairs (26.12), no geometry kept, built from their parameters. A monolithic U: run 67 from x 90 to 97 (4 ft wide),
  // 8 risers of 0.625 ft up to 5 ft, treads 1 ft; its type's structural depth 1 ft square to the line through its risers'
  // bases (slope 0.625; as the reader's authors found it on a real project - till 26.12 taken from the treads' fronts,
  // a riser higher) - the steps' area 0.625 · (1 + … + 7) less what lies under the underside (from where it meets the
  // floor to x 7), × 4 ft; landing 68, 4 × 8 ft, 1 ft thick under its top at 5 ft; run 69 the same
  // back, 5 to 10 ft. Stair 72: 5 risers of 0.6 ft, treads 0.9 deep, 0.15 thick, their fronts on the riser lines,
  // risers 0.08 thick, 0.1 behind them, reaching down behind the tread below and up to the next one's underside (the
  // last too): 4 · 1.0 · 0.15 · 3 + (0.45 + 4 · 0.6) · 0.08 · 3.
  const h = 0.625, slope = 0.625, under = (x: number) => slope * x - Math.hypot(1, slope), x0 = Math.hypot(1, slope) / slope;
  const runWant = (0.625 * 28 - 0.5 * (7 - x0) * under(7)) * 4 * FT ** 3;
  const r1 = by(c, 67), ld = by(c, 68), r2 = by(c, 69), rb = by(c, 73);
  check(`…stair run 67: ${(vol(r1?.triangles ?? new Float32Array()) / FT ** 3).toFixed(4)} ft³ of ${(runWant / FT ** 3).toFixed(4)}, x 90 to 97, y 0 to 4, up to its last tread at 4.375 ft`, !!r1 && near(vol(r1.triangles), runWant, 1e-5) && boxIs(box(r1.triangles), [90 * FT, 0, 0, 97 * FT, 4 * FT, 4.375 * FT]), show(c));
  check("…its steps: a tread's front at each riser line, 0.625 ft up per tread", !!r1 && [1, 2, 3, 4, 5, 6, 7].every((k) => { const t = r1.triangles; for (let i = 0; i < t.length; i += 3) if (Math.abs(t[i] - (90 + k - 1) * FT) < 0.01 && Math.abs(t[i + 2] - k * h * FT) < 0.01) return true; return false; }), show(c));
  check("…landing 68: 4 × 8 × 1 ft under its top at 5 ft", !!ld && near(vol(ld.triangles), 32 * FT ** 3, 1e-5) && boxIs(box(ld.triangles), [97 * FT, 0, 4 * FT, 101 * FT, 8 * FT, 5 * FT]), show(c));
  check("…run 69 the same, back from the landing, 5 to 9.375 ft", !!r2 && near(vol(r2.triangles), runWant, 1e-5) && boxIs(box(r2.triangles), [90 * FT, 4 * FT, 5 * FT, 97 * FT, 8 * FT, 9.375 * FT]), show(c));
  // (34 m out, its volume within 5e-5 as the joints'.)
  check("…stair 72's treads and risers, one solid: 2.484 ft³, from x 110 (the first tread's front) to 113.78 (the last riser's back), up to 2.85 ft", !!rb && near(vol(rb.triangles), 2.484 * FT ** 3, 5e-5) && boxIs(box(rb.triangles), [110 * FT, 0, 0, 113.78 * FT, 3 * FT, 2.85 * FT]), show(c));
  check("…all closed and facing out; the stairs themselves counted as built by their parts, nothing said", [r1, ld, r2, rb].every((m) => !!m && closed(m.triangles) && vol(m.triangles) > 0) && c.counts["stairs (built as their runs and landings)"] === 4 && !c.notes.some((n) => /stair|landing/.test(n)), show(c));
  // A rail (26.12): its type's profile - a 0.2 × 0.15 ft rectangle about its origin less a 0.1 × 0.05 one, 0.025 ft² -
  // swept along its path from (90, -0.5, 3.625) up to (97, -0.5, 8), on to (101.5, -0.5, 8), round to (101.5, 8, 8),
  // mitred at the bends: the profile's area × the path's length (its centre on the path), √(7² + 4.375²) + 4.5 + 8.5.
  const rl = by(c, 77);
  const railWant = 0.025 * (Math.hypot(7, 4.375) + 4.5 + 8.5) * FT ** 3;
  check(`…the rail along its path, mitred: ${(vol(rl?.triangles ?? new Float32Array()) / FT ** 3).toFixed(5)} ft³ of ${(railWant / FT ** 3).toFixed(5)}`, !!rl && near(vol(rl.triangles), railWant, 5e-5), show(c));
  // Its box: across the path ±0.1 (y −0.6 to −0.4 along the first pieces, x 101.4 to 101.6 along the last), its top
  // 0.075 over the path at the landing; at its foot the cap square to the slope.
  const rb2 = rl ? box(rl.triangles) : [];
  check("…closed, facing out, beside the stair (y from −0.6), over the landing to 8.075 ft, round the corner to x 101.6", !!rl && closed(rl.triangles) && vol(rl.triangles) > 0 && Math.abs(rb2[1] + 0.6 * FT) < 0.01 && Math.abs(rb2[5] - 8.075 * FT) < 0.01 && Math.abs(rb2[3] - 101.6 * FT) < 0.01 && Math.abs(rb2[4] - 8 * FT) < 0.01, JSON.stringify(rb2));
  check("…the rail named by its type, nothing said of it", rl?.name === "Ground / Tube Rail:77" && !c.notes.some((n) => /rail/.test(n)), show(c));
  // Curtain wall parts (26.12), each a family instance of its own symbol: a panel - its 4 × 6 ft cell on its plane,
  // 0.1 thick about it - at (120, 0, 0); a mullion 6 ft up at (124, 0, 0), 0.1 ft wide each side of its path, 0.4 thick
  // about 0.1 along its normal (y); one the same, its 4 ft path turned by its instance to run along x at 6 ft up.
  const pn = by(c, 78), mv = by(c, 80), mh = by(c, 82);
  check("…a curtain panel: 4 × 6 × 0.1 ft about its plane (y −0.05 to 0.05)", !!pn && near(vol(pn.triangles), 2.4 * FT ** 3, 5e-5) && boxIs(box(pn.triangles), [120 * FT, -0.05 * FT, 0, 124 * FT, 0.05 * FT, 6 * FT]), show(c));
  check("…a mullion up its path: 0.2 × 0.4 × 6 ft, y −0.1 to 0.3", !!mv && near(vol(mv.triangles), 0.48 * FT ** 3, 5e-5) && boxIs(box(mv.triangles), [123.9 * FT, -0.1 * FT, 0, 124.1 * FT, 0.3 * FT, 6 * FT]), show(c));
  check("…a mullion turned by its instance: along x from 120 to 124, 5.9 to 6.1 ft up", !!mh && near(vol(mh.triangles), 0.32 * FT ** 3, 5e-5) && boxIs(box(mh.triangles), [120 * FT, -0.1 * FT, 5.9 * FT, 124 * FT, 0.3 * FT, 6.1 * FT]), show(c));
  check("…all closed and facing out, nothing said of them", [pn, mv, mh].every((m) => !!m && closed(m.triangles) && vol(m.triangles) > 0) && !c.notes.some((n) => /mullion|panel/.test(n)), show(c));
  // A mullion of a custom profile (26.12): the rail's tube profile family type (0.2 × 0.15 ft, a 0.1 × 0.05 hole), its x
  // across the path, 6 ft up at (127, 0, 0): 0.025 × 6 = 0.15 ft³. A mullion along x from (120, 0, 3), its end trimmed
  // to the side of the vertical mullion at x = 124 (0.1 ft wide that way): 3.9 ft of 0.2 × 0.4 = 0.312 ft³.
  // (The tube's volume to 2e-4: its points are single floats 38.7 m out, a step of 0.004 mm against its 30 mm hole.)
  const mc = by(c, 94), mt = by(c, 96);
  check(`…a mullion of a profile family: ${(vol(mc?.triangles ?? new Float32Array()) / FT ** 3).toFixed(5)} ft³ of 0.15, x 126.9 to 127.1, y −0.075 to 0.075`, !!mc && near(vol(mc.triangles), 0.15 * FT ** 3, 2e-4) && boxIs(box(mc.triangles), [126.9 * FT, -0.075 * FT, 0, 127.1 * FT, 0.075 * FT, 6 * FT]), show(c));
  check(`…a mullion's end trimmed to its neighbour's side: x 120 to 123.9, ${(vol(mt?.triangles ?? new Float32Array()) / FT ** 3).toFixed(5)} ft³ of 0.312`, !!mt && near(vol(mt.triangles), 0.312 * FT ** 3, 5e-5) && boxIs(box(mt.triangles), [120 * FT, -0.1 * FT, 2.9 * FT, 123.9 * FT, 0.3 * FT, 3.1 * FT]), show(c));
  check("…both closed and facing out, nothing said of them", [mc, mt].every((m) => !!m && closed(m.triangles) && vol(m.triangles) > 0) && !c.notes.some((n) => /mullion/.test(n)), c.notes.join(" | "));
  // A wall sweep (26.12): its profile family's 0.3 × 0.2 ft rectangle from its origin, on side 1 (mirrored to the right
  // of its path) and flipped (hanging down), along (130, 0, 3) → (136, 0, 3) → (136, 4, 3), mitred: the corner turns
  // left, the profile on the outside, its centre 0.15 ft out - 0.06 ft² × (10 + 2 × 0.15) ft.
  // (No type in the sample: named by its class, "WallSweep-84".)
  const ws = c.meshes.find((m) => m.name.endsWith("WallSweep-84"));
  check(`…a wall sweep along its path, to the right of it and hanging down: ${(vol(ws?.triangles ?? new Float32Array()) / FT ** 3).toFixed(5)} ft³ of 0.618, x 130 to 136.3, y −0.3 to 4, 2.8 to 3 ft up`, !!ws && near(vol(ws.triangles), 0.618 * FT ** 3, 5e-5) && boxIs(box(ws.triangles), [130 * FT, -0.3 * FT, 2.8 * FT, 136.3 * FT, 4 * FT, 3 * FT]), show(c));
  // A wall sweep with returns (26.12): the cornice (0.3 × 0.2 ft, left of its path, the wall on the right) along
  // (130, 10, 3) → (134, 10, 3); its start's return turns 90° with no length - the start cut on the mitre the turn
  // makes; its end's 90° into the wall for 0.5 ft. Its profile's middle 0.15 ft out: 4.3 ft along, 0.65 ft back into
  // the wall - 0.06 × 4.95 = 0.297 ft³.
  const wr = c.meshes.find((m) => m.name.endsWith("WallSweep-98"));
  check(`…a wall sweep's returns: ${(vol(wr?.triangles ?? new Float32Array()) / FT ** 3).toFixed(5)} ft³ of 0.297, x 129.7 to 134.3, y 9.5 to 10.3`, !!wr && near(vol(wr.triangles), 0.297 * FT ** 3, 5e-5) && boxIs(box(wr.triangles), [129.7 * FT, 9.5 * FT, 3 * FT, 134.3 * FT, 10.3 * FT, 3.2 * FT]), show(c));
  check("…closed and facing out, nothing said of its returns", !!wr && closed(wr.triangles) && vol(wr.triangles) > 0 && !c.notes.some((n) => /return/.test(n)), c.notes.join(" | "));
  // A slab edge (26.12): its type's profile 0.5 × 1 ft from its origin, moved 0.2 across and 1 down by its offsets, to
  // the left of its loops at 1 ft: a 6 ft line (3 ft³) and a 4 ft square counter-clockwise - the profile inside it, its
  // centre 0.45 in: 0.5 × 4 × 3.1 = 6.2 ft³.
  const se = by(c, 87);
  check(`…a slab edge along its two loops: ${(vol(se?.triangles ?? new Float32Array()) / FT ** 3).toFixed(5)} ft³ of 9.2, x 140 to 153.8, y 0.2 to 3.8, 0 to 1 ft up`, !!se && near(vol(se.triangles), 9.2 * FT ** 3, 5e-5) && boxIs(box(se.triangles), [140 * FT, 0.2 * FT, 0, 153.8 * FT, 3.8 * FT, 1 * FT]), show(c));
  check("…both closed and facing out, nothing said of them", [ws, se].every((m) => !!m && closed(m.triangles) && vol(m.triangles) > 0) && !c.notes.some((n) => /wall sweep|slab edge/.test(n)), `${ws?.name}; ${se?.name}; ${c.notes.filter((n) => /sweep|edge|84|87/.test(n)).join(" | ")}`);
  // A spiral run (26.12), of the monolithic run type (structural depth 1 ft): about (170, 0), radii 1 and 4 ft, 7 risers
  // from 0 to 4.2 ft, 180° counter-clockwise in 30° treads. Its side outline as a straight run's along its middle line
  // (radius 2.5: π·2.5 ft long) - treads (k + 1)·0.6 ft up, the underside 1 ft below the line through its risers' bases (square to it), cut
  // at the bottom - bent round: volume = the outline's area × (4² − 1²) / 2 / 2.5, less what the 5° chords cut off
  // (× sin 5° / 5°; the climbing faces in four triangles round their middles, so they keep to it).
  {
    const h = 0.6, rise = 4.2, rw = 2.5, L = Math.PI * rw, m = (rise - h) / L, dd = Math.sqrt(1 + m * m);
    const x0 = dd / m;
    const area = (h * L / 6) * 21 - 0.5 * (L - x0) * (rise - h - dd);
    const d5 = (5 * Math.PI) / 180;
    const want = ((area * (16 - 1)) / 2 / rw) * (Math.sin(d5) / d5);
    const sp = by(c, 91);
    check(`…a spiral run bent round its centre: ${(vol(sp?.triangles ?? new Float32Array()) / FT ** 3).toFixed(4)} ft³ of ${want.toFixed(4)}, x 166 to 174, y 0 to 4, up to its last tread at 3.6 ft`, !!sp && near(vol(sp.triangles), want * FT ** 3, 5e-5) && boxIs(box(sp.triangles), [166 * FT, 0, 0, 174 * FT, 4 * FT, 3.6 * FT]), show(c));
    check("…closed and facing out, nothing said of it", !!sp && closed(sp.triangles) && vol(sp.triangles) > 0 && !c.notes.some((n) => /stair run 91|spiral/.test(n)), c.notes.join(" | "));
  }
  // A winder run (26.12), monolithic (structural depth 1 ft): 5 risers from 0 to 3 ft, their lines x = 180 and 181,
  // then fanning out to (182, 0)–(181.5, 3), (183, 0)–(182, 3), (184, 0)–(182.5, 3). Each step the plan between its
  // riser lines, from its tread (0.6, 1.2, 1.8, 2.4 ft) down to 1 ft under the tread before (0, 0, 0.2, 0.8):
  // 3 × 0.6 + 2.25 × (1.2 + 1.6 + 1.6) = 11.7 ft³.
  const wd = by(c, 93);
  check(`…a winder run step by step from its riser lines: ${(vol(wd?.triangles ?? new Float32Array()) / FT ** 3).toFixed(4)} ft³ of 11.7, x 180 to 184, y 0 to 3, up to 2.4 ft`, !!wd && near(vol(wd.triangles), 11.7 * FT ** 3, 5e-5) && boxIs(box(wd.triangles), [180 * FT, 0, 0, 184 * FT, 3 * FT, 2.4 * FT]), show(c));
  check("…closed and facing out, nothing said of it", !!wd && closed(wd.triangles) && vol(wd.triangles) > 0 && !c.notes.some((n) => /stair run 93/.test(n)), c.notes.join(" | "));
  check("…the platform itself: 25 ft³, its top 2 ft up; nothing said of either", !!platform && near(vol(platform.triangles), 25 * FT ** 3, 1e-5) && !c.notes.some((n) => /wall 53|element 52/.test(n)), show(c));
}

// Damaged
const bytes = new Uint8Array(readFileSync("tests/fixtures/cad/building.rvt"));
const cut = await readBytes(bytes.slice(0, 1500), "cut.rvt");
check("a damaged .rvt (cut short): nothing, and why", cut.meshes.length === 0 && cut.notes.some((n) => n.startsWith("not an .rvt/.rfa file that can be read")), show(cut));
check("…which reads as its own reason", cadRefusal(cut.notes).startsWith("it isn't an .rvt/.rfa file"), cadRefusal(cut.notes));
// Projects linked into one: in a .zip with it (linked.zip: projekt/Budynek.rvt links linked.rvt - the house - 100 ft
// along x; the house names linked.rvt as its own link, itself).
{
  const [z, alone, house] = [await read("linked.zip"), await read("building.rvt"), await read("house.rvt")];
  check("linked.zip: opened by the project that links, not the one linked", z.main === "Budynek.rvt", z.main);
  const theirs = z.meshes.filter((m) => m.name.startsWith("linked / "));
  check("…its own elements and all the linked one's, named by its file", z.meshes.length === alone.meshes.length + house.meshes.length && theirs.length === house.meshes.length, z.meshes.map((m) => m.name));
  const same = theirs.every((m) => { const h = house.meshes.find((x) => x.name.split(" / ").pop() === m.name.split(" / ").pop())!; return h.triangles.length === m.triangles.length && h.triangles.every((v, k) => Math.abs(m.triangles[k] - v - (k % 3 === 0 ? 100 * FT : 0)) < 0.02); });
  check("…each 100 ft along x of where it is in its own file", same);
  check("…one linked file put in place, the link to itself left out, said", z.counts["linked files placed"] === 1 && z.notes.some((n) => /linked\.rvt links itself/.test(n)), z.notes);
  check("the project alone: the file it links named", alone.notes.includes("links to other .rvt files: linked.rvt"), alone.notes);
}
done();
