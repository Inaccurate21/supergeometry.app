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
check("…wall 30: 20 ft along x, 6 in thick about its line, 10 ft high", !!wa && boxIs(box(wa.triangles), [0, -0.25 * FT, 0, 20 * FT, 0.25 * FT, 10 * FT]) && near(vol(wa.triangles), 20 * 0.5 * 10 * FT ** 3), show(b));
check("…wall 31: 12 ft along y", !!wb && boxIs(box(wb.triangles), [-0.25 * FT, 0, 0, 0.25 * FT, 12 * FT, 10 * FT]) && near(vol(wb.triangles), 12 * 0.5 * 10 * FT ** 3), show(b));
check("…the floor: 20 × 12 ft, 6 in down from its top, less its hole", !!fl && boxIs(box(fl.triangles), [0, 0, -0.5 * FT, 20 * FT, 12 * FT, 0]) && vol(fl.triangles) < 20 * 12 * 0.5 * FT ** 3 && vol(fl.triangles) > 0.9 * 20 * 12 * 0.5 * FT ** 3, show(b));
check("…walls and floor closed and facing out", [wa, wb, fl].every((m) => !!m && closed(m.triangles) && vol(m.triangles) > 0), show(b));
check("…on the ground level, named by family and type", [wa, wb, fl].every((m) => m!.name.startsWith("Ground / ")) && wa!.name === "Ground / Basic Wall:Brick 6:30", show(b));
check("…the brick material's colour", wa?.colour === "#c06030" && wb?.colour === "#c06030", show(b));
check("…the chair (only its box known) left out and counted", b.counts["only a box known (left out)"] === 1, show(b));

// The house
const h = await read("house.rvt");
check("house.rvt: the third wall besides (four elements)", h.meshes.length === 4 && !!by(h, 45) && near(vol(by(h, 45)!.triangles), 12 * 0.5 * 10 * FT ** 3), show(h));
check("…roof, door and window left out (not built here) and counted", h.counts["only a box known (left out)"] === 4, show(h));

// Damaged
const bytes = new Uint8Array(readFileSync("tests/fixtures/cad/building.rvt"));
const cut = await readBytes(bytes.slice(0, 1500), "cut.rvt");
check("a damaged .rvt (cut short): nothing, and why", cut.meshes.length === 0 && cut.notes.some((n) => n.startsWith("not an .rvt/.rfa file that can be read")), show(cut));
check("…which reads as its own reason", cadRefusal(cut.notes).startsWith("it isn't an .rvt/.rfa file"), cadRefusal(cut.notes));
done();
