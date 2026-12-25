// Run: npx tsx tests/rvtForms.test.ts
// A family's forms (.rfa) made our steps (src/io/rvtForms.ts). First a whole file - tests/fixtures/cad/forms.rfa,
// written by the reader's test writer (what each form is: wasm/f3d/crates/rvt/src/testfile.rs, forms_family) - read
// by the module, made and built; then forms handed over one by one. Every volume is worked out here by hand.
// (The file is ours: how a real family names its forms' own fields is not known - see the reader's forms.rs.)
import { readFileSync } from "node:fs";
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { check, done } from "./kit";
import { readCad } from "../src/kernel/f3dBuild";
import { bodyHealth } from "../src/kernel/engine";
import { isVoid, makeRvtForms, type FormCurve, type RvtForm } from "../src/io/rvtForms";

setOC(await (opencascade as unknown as () => Promise<any>)());
let n = 0;
const newId = (t: string) => `${t}-${++n}`;
const build = async (s: Parameters<typeof bodyHealth>[0]) => (await bodyHealth(s)).map((b) => ({ id: b.id, volume: b.volume, box: b.box.flat() }));
const FT = 304.8;
const near = (a: number | null | undefined, b: number, e = 1e-4) => typeof a === "number" && Math.abs(a - b) <= e * Math.max(1, Math.abs(b));

const got = await readCad(new Uint8Array(readFileSync("tests/fixtures/cad/forms.rfa")), "forms.rfa", readFileSync("src/io/f3d/sg_cad.wasm"));
const forms = got.forms ?? [];
check("forms.rfa: ten forms, each with its box", forms.length === 10 && forms.every((f) => f.box?.length === 6), JSON.stringify(forms.map((f) => [f.id, f.kind, f.sketches.map((s) => [s.field, s.curves.length])])));
const by = (id: number) => forms.find((f) => f.id === id)!;
check("…their kinds", [100, 110, 120, 130, 140, 150].map((i) => by(i).kind).join() === "extrusion,extrusion,revolution,blend,sweep,sweptblend");
check("…each its own sketches' curves: found by the table's owners or by the curves naming their sketch", by(100).sketches[0].curves.length === 6 && by(110).sketches[0].curves.length === 4 && by(140).sketches.map((s) => s.curves.length).join() === "2,4", JSON.stringify(by(100)));
check("…the void told from the solids", isVoid(by(110)) === true && isVoid(by(100)) === false);

const made = await makeRvtForms(forms, newId, build);
const built = await build(made.steps);
const vol = (id: number) => built.find((b) => b.id === made.bodies.get(id)?.[0])?.volume;
const ft = (v: number) => v * FT ** 3;
const say = (id: number) => `${(vol(id) ?? NaN) / FT ** 3} ft³; ${JSON.stringify(made.left.map((l) => [l.form.id, l.why]))}`;
check("the extrusion with its hole, less the void's quarter of a foot at its corner", near(vol(100), ft(4 * 2 - Math.PI * 0.25 - 0.25)), say(100));
check("the ring, all the way round: π (2² − 1²)", near(vol(120), ft(Math.PI * 3)), say(120));
check("the blend: a square of 2 to one of 1 over 3 ft (h/3 · (4 + 1 + 2))", near(vol(130), ft(7)), say(130));
check("the sweep round a corner, its profile drawn halfway: 0.16 ft² over 6 ft (mitred)", near(vol(140), ft(0.16 * 6)), say(140));
check("the swept blend: 1² to 0.5² over 4 ft", near(vol(150), ft((4 / 3) * (1 + 0.25 + 0.5))), say(150));
check("half a turn: half a ring, over +y", near(vol(160), ft((Math.PI * 3) / 2)), say(160));
check("the leaning extrusion: 2 × 1 × 3", near(vol(170), ft(6)), say(170));
check("the one void cut, and it is gone", made.cut === 1 && built.length === 7, JSON.stringify(built.map((b) => b.id)));
check("a curve that can't be read: left out, and why", made.left.some((l) => l.form.id === 180 && /can't be read/.test(l.why)), JSON.stringify(made.left.map((l) => l.why)));
check("a sketch that doesn't fit its box: left out rather than built wrong", made.left.some((l) => l.form.id === 190 && /box/.test(l.why)) && made.left.length === 2);
check("each made of a sketch and a step that can be edited", made.steps.filter((s) => s.type === "sketch").length === 12 && ["extrude", "revolve", "loft", "sweep"].every((t) => made.steps.some((s) => s.type === t)), made.steps.map((s) => s.type).join());

// ---- one by one (mm)
const L = (...p: number[][]): FormCurve[] => p.slice(1).map((b, i) => ({ k: "line", a: p[i], b }));
const ring = (...p: number[][]) => L(...p, p[0]);
const arc = (c: number[], x: number[], y: number[], r: number, t0 = 0, t1 = 2 * Math.PI, ry = r): FormCurve => ({ k: "arc", c, x, y, rx: r, ry, t0, t1 });
const form = (kind: RvtForm["kind"], box: number[], sketches: { field?: string; curves: FormCurve[] }[], more: Partial<RvtForm> = {}): RvtForm => ({ id: ++n, kind, box, sketches: sketches.map((s) => ({ field: s.field ?? null, curves: s.curves })), flags: [["m_isVoid", false]], numbers: [], unread: 0, ...more });
async function one(what: string, f: RvtForm | RvtForm[], want: number[] | string) {
  const m = await makeRvtForms([f].flat(), newId, build);
  const b = await build(m.steps);
  const ok = typeof want === "string" ? m.left.length === 1 && !b.length && m.left[0].why.includes(want) : !m.left.length && b.length === want.length && want.every((v) => b.some((x) => near(x.volume, v, 1e-3)));
  check(what, ok, JSON.stringify({ volumes: b.map((x) => x.volume), want, left: m.left.map((l) => l.why) }));
  return m;
}
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
await one("an extrusion that starts away from its sketch (10 to 30 over it)", form("extrusion", [0, 0, 10, 40, 20, 30], [{ curves: ring([0, 0, 0], [40, 0, 0], [40, 20, 0], [0, 20, 0]) }]), [16000]);
await one("…and one that goes down from it", form("extrusion", [0, 0, -5, 40, 20, 0], [{ curves: ring([0, 0, 0], [40, 0, 0], [40, 20, 0], [0, 20, 0]) }]), [4000]);
await one("a slot on a wall: lines and half circles the other way round", form("extrusion", [-10, 0, 0, 30, 8, 20], [{ curves: [...L([0, 0, 0], [20, 0, 0]), ...L([20, 0, 20], [0, 0, 20]), arc([20, 0, 10], X, Z, 10, -Math.PI / 2, Math.PI / 2), arc([0, 0, 10], X, Z, 10, Math.PI / 2, (3 * Math.PI) / 2)] }]), [(400 + Math.PI * 100) * 8]);
await one("an ellipse", form("extrusion", [-20, -10, 0, 20, 10, 5], [{ curves: [arc([0, 0, 0], X, Y, 20, 0, 2 * Math.PI, 10)] }]), [Math.PI * 200 * 5]);
await one("half an ellipse closed by a line", form("extrusion", [-20, 0, 0, 20, 10, 5], [{ curves: [arc([0, 0, 0], X, Y, 20, 0, Math.PI, 10), ...L([-20, 0, 0], [20, 0, 0])] }]), [Math.PI * 100 * 5]);
await one("two shapes apart: a body each", form("extrusion", [0, 0, 0, 30, 10, 10], [{ curves: [...ring([0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]), ...ring([20, 0, 0], [30, 0, 0], [30, 10, 0], [20, 10, 0])] }]), [1000, 1000]);
await one("a turn whose axis runs along the profile's edge (a cylinder)", form("revolution", [-10, -10, 0, 10, 10, 30], [{ curves: [...ring([0, 0, 0], [10, 0, 0], [10, 0, 30], [0, 0, 30]), ...L([0, 0, -5], [0, 0, 35])] }]), [Math.PI * 100 * 30]);
await one("a quarter turn that starts off its sketch (from 90° to 180°, over +y to −x)", form("revolution", [-20, 0, 0, 0, 20, 10], [{ curves: [...ring([10, 0, 0], [20, 0, 0], [20, 0, 10], [10, 0, 10]), ...L([0, 0, 0], [0, 0, 10])] }], { numbers: [["m_startAngle", Math.PI / 2], ["m_endAngle", Math.PI]] }), [(Math.PI * 300 * 10) / 4]);
await one("a turn with no axis: said", form("revolution", [0, 0, 0, 10, 10, 10], [{ curves: ring([0, 0, 0], [10, 0, 0], [10, 0, 10], [0, 0, 10]) }]), "axis");
const two = [ring([0, 0, 0], [20, 0, 0], [20, 20, 0], [0, 20, 0]), ring([5, 5, 0], [15, 5, 0], [15, 15, 0], [5, 15, 0])];
await one("a blend whose two shapes are drawn in one plane, named bottom and top", form("blend", [0, 0, 0, 20, 20, 30], [{ field: "m_bottomSketchId", curves: two[0] }, { field: "m_topSketchId", curves: two[1] }]), [(30 / 3) * (400 + 100 + 200)]);
await one("…not named: left out, not guessed", form("blend", [0, 0, 0, 20, 20, 30], [{ curves: two[0] }, { curves: two[1] }]), "on top");
await one("a sweep along a line and an arc (a handle): Pappus", form("sweep", [0, -2, -2, 32, 20, 2], [{ curves: [...L([0, 0, 0], [10, 0, 0]), arc([10, 20, 0], X, Y, 20, -Math.PI / 2, 0)] }, { curves: [arc([5, 0, 0], Y, Z, 2)] }]), [Math.PI * 4 * (10 + 10 * Math.PI)]);
await one("a sweep all the way round a ring: Pappus", form("sweep", [-22, -22, -2, 22, 22, 2], [{ field: "m_pathSketchId", curves: [arc([0, 0, 0], X, Y, 20)] }, { field: "m_profileSketchId", curves: [arc([20, 0, 0], X, Z, 2)] }]), [Math.PI * 4 * 40 * Math.PI]);
await one("a void through two solids cuts both", [form("extrusion", [0, 0, 0, 10, 10, 10], [{ curves: ring([0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]) }]), form("extrusion", [20, 0, 0, 30, 10, 10], [{ curves: ring([20, 0, 0], [30, 0, 0], [30, 10, 0], [20, 10, 0]) }]), form("extrusion", [-5, 4, 4, 35, 6, 6], [{ curves: ring([-5, 4, 4], [-5, 6, 4], [-5, 6, 6], [-5, 4, 6]) }], { flags: [["m_isSolid", false]] })], [960, 960]);
await one("…and a void of two shapes cuts one solid twice", [form("extrusion", [0, 0, 0, 40, 10, 10], [{ curves: ring([0, 0, 0], [40, 0, 0], [40, 10, 0], [0, 10, 0]) }]), form("extrusion", [5, 2, 0, 25, 4, 10], [{ curves: [...ring([5, 2, 0], [7, 2, 0], [7, 4, 0], [5, 4, 0]), ...ring([23, 2, 0], [25, 2, 0], [25, 4, 0], [23, 4, 0])] }], { flags: [["m_isVoid", true]] })], [4000 - 80]);
await one("a void cuts the second of a form's two bodies", [form("extrusion", [0, 0, 0, 30, 10, 10], [{ curves: [...ring([0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]), ...ring([20, 0, 0], [30, 0, 0], [30, 10, 0], [20, 10, 0])] }]), form("extrusion", [22, 2, 0, 24, 4, 10], [{ curves: ring([22, 2, 0], [24, 2, 0], [24, 4, 0], [22, 4, 0]) }], { flags: [["m_isVoid", true]] })], [1000, 960]);
const alone = await one("a void that meets nothing: nothing shown of it", form("extrusion", [0, 0, 0, 10, 10, 10], [{ curves: ring([0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]) }], { flags: [["m_bVoid", true]] }), []);
check("…and no cut counted", alone.cut === 0);
const unsaid = await one("a form that doesn't say if it is a void comes in as a solid, and is counted", form("extrusion", [0, 0, 0, 10, 10, 10], [{ curves: ring([0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]) }], { flags: [["m_locked", true]] }), [1000]);
check("…counted", unsaid.unsaid === 1);
await one("curves that cross: said", form("extrusion", [0, 0, 0, 10, 10, 10], [{ curves: [...ring([0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]), ...L([0, 0, 0], [10, 10, 0])] }]), "branch");
done();
