// Run: npx tsx tests/unitchange.test.ts
// The project's unit changed: nothing changes size. Every formula - a variable's, a step's, a sketch dimension's -
// comes to what it came to before, in each unit in turn and back.
import { keepSizes } from "../src/doc/unitChange";
import { kindOfPath, resolveDoc } from "../src/doc/params";
import type { ProjectDoc, Units } from "../src/doc/types";
import { evaluate, setUnits, setVariables } from "../src/units";

let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, info);
};

const make = (): ProjectDoc =>
  ({
    format: "super",
    version: 2,
    name: "t",
    units: "mm",
    variables: [
      { name: "od", expr: "160" },
      { name: "bore", expr: "40" },
      { name: "wall", expr: "10 mm" },
      { name: "hubD", expr: "bore + 2*wall" },
      { name: "pcd", expr: "(od + hubD) / 2" },
      { name: "n", expr: "6" },
      { name: "pitch", expr: "od / n" },
      { name: "gap", expr: "od / 2 + 5" },
      { name: "lip", expr: "3 * 4" },
      { name: "half", expr: "10 / 4" },
      { name: "root", expr: "sqrt(16) + 1" },
      { name: "inch", expr: "1 in + 2" },
      { name: "neg", expr: "-(od + 3)" },
      { name: "tilt", expr: "30 deg" },
      { name: "small", expr: "1e-3 + 2" },
      { name: "big", expr: "max(od, 200) - min(3, bore)" },
    ],
    features: [
      {
        id: "s1",
        name: "Sketch 01",
        type: "sketch",
        plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] },
        entities: [],
        constraints: [
          { id: "c1", type: "dim", curves: ["a"], prop: "diameter", value: 0, expr: "od" },
          { id: "c2", type: "dim", curves: ["b"], prop: "length", value: 0, expr: "pcd / 2 + 1.5" },
          { id: "c3", type: "dim", curves: ["b"], prop: "angle", value: 0, expr: "tilt * 2" },
          { id: "c4", type: "fix", pts: [{ e: "a", p: "c" }], at: [0, 0], atExpr: ["pcd / 2", "n * 2"] },
        ],
      },
      { id: "e1", name: "Extrude 01", type: "extrude", exprs: { distance: "-(wall + 12)", taper: "n / 12" } },
      { id: "t1", name: "Pattern 01", type: "transform", exprs: { "op.count": "n", "op.translate.0": "pitch + 2", "op.rotate.angle": "360 / n" } },
      { id: "t2", name: "Pattern 02", type: "transform", exprs: { "op.count": "floor(od / 25)", "op.translate.1": "n * 10" } },
    ],
    views: [],
    hidden: [],
    pins: [],
    names: {},
  }) as unknown as ProjectDoc;

/** What every formula of the project comes to (mm, degrees, plain numbers). */
function all(doc: ProjectDoc): Record<string, number | null> {
  setUnits(doc.units);
  setVariables(doc.variables);
  const out: Record<string, number | null> = {};
  for (const f of doc.features as any[]) {
    for (const [path, expr] of Object.entries(f.exprs ?? {})) out[`${f.id}.${path}`] = evaluate(expr as string, kindOfPath(path));
    for (const c of f.constraints ?? []) {
      if (c.expr) out[`${f.id}.${c.id}`] = evaluate(c.expr, c.prop === "angle" ? "angle" : "length");
      (c.atExpr ?? []).forEach((e: string | null, i: number) => e && (out[`${f.id}.${c.id}.at${i}`] = evaluate(e, "length")));
    }
  }
  // Each variable as a length too - but for the ones that are counts or angles (those are checked where they are used).
  // (od is used to count with - floor(od / 25) - so it stays a plain number too, and each length made from it is fixed.)
  for (const v of doc.variables) if (!["n", "tilt", "od"].includes(v.name)) out[`var ${v.name}`] = evaluate(v.name, "length");
  return out;
}

const near = (a: number | null, b: number | null) => a !== null && b !== null && Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a));
const doc = make();
const first = all(doc);
check("every formula reads to begin with", Object.values(first).every((v) => v !== null), JSON.stringify(Object.entries(first).filter(([, v]) => v === null)));
check("the bore is 40 mm, the pitch 26.667, the count 6", near(first["var bore"], 40) && near(first["var pitch"], 160 / 6) && first["t1.op.count"] === 6);

// Without it, this is what a change of unit did.
const naive = make();
naive.units = "in";
check("left alone, inches make the bore 40 in (1016 mm)", near(all(naive)["var bore"], 1016));

let from: Units = "mm";
for (const to of ["in", "cm", "ft", "m", "mm", "in", "mm"] as Units[]) {
  const r = keepSizes(doc, from, to);
  doc.units = to;
  const now = all(doc);
  const off = Object.keys(first).filter((k) => !near(now[k], first[k]));
  check(`${from} to ${to}: every size as it was`, !off.length && !r.lost, off.map((k) => `${k}: ${first[k]} -> ${now[k]}`).join("; ") + (r.lost ? ` lost ${r.lost}` : ""));
  from = to;
}
console.log("     " + doc.variables.map((v) => `${v.name} = ${v.expr}`).join(" | "));
check("a count is still a plain number", doc.variables.find((v) => v.name === "n")!.expr === "6");
check("an angle is left alone", doc.variables.find((v) => v.name === "tilt")!.expr === "30 deg");
check("a length that had its unit is left alone", doc.variables.find((v) => v.name === "wall")!.expr === "10 mm");
check("a plain length says its unit", doc.variables.find((v) => v.name === "bore")!.expr === "40 mm");
check("one that is counted with stays plain", doc.variables.find((v) => v.name === "od")!.expr === "160");
check("a formula of variables only is left alone", doc.variables.find((v) => v.name === "hubD")!.expr === "bore + 2*wall");
// The same unit: nothing touched.
const same = make();
check("no change of unit: nothing rewritten", keepSizes(same, "mm", "mm").changed === 0 && JSON.stringify(same) === JSON.stringify(make()));

// A variable used only as a sketch pattern's count stays a count (it became "6 in", a count of 152).
{
  const d = {
    format: "super", version: 2, name: "t", units: "in",
    variables: [{ name: "n", expr: "6" }],
    features: [{ id: "s1", name: "Sketch 01", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: [], constraints: [], repeats: [{ countExpr: "n", count: 6 }] }],
  } as unknown as ProjectDoc;
  keepSizes(d, "in", "mm");
  setUnits("mm");
  setVariables(d.variables);
  check("a sketch pattern's count stays a count", d.variables[0].expr === "6" && evaluate("n", "number") === 6, d.variables[0].expr);
}

// An ellipse's turn typed with a formula is an angle: not scaled by the unit, and an angle variable reads in it.
{
  const mk = (units: Units, expr: string) =>
    ({
      format: "super", version: 2, name: "t", units,
      variables: [{ name: "t", expr: "15" }, { name: "d", expr: "30 deg" }],
      features: [{ id: "s1", name: "Sketch 01", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] },
        entities: [{ id: "e", kind: "ellipse", center: [0, 0], rx: 10, ry: 5, rotation: 0 }],
        constraints: [{ id: "c1", type: "dim", curves: ["e"], prop: "turn", value: 0, expr }] }],
    }) as unknown as ProjectDoc;
  const turned = (d: ProjectDoc) => (resolveDoc(d), ((d.features[0] as any).entities[0].rotation * 180) / Math.PI);
  check("an ellipse turned by t * 2 in an inch project is turned 30 degrees", Math.abs(turned(mk("in", "t * 2")) - 30) < 1e-9);
  check("an ellipse turned by a variable of 30 deg is turned 30 degrees", Math.abs(turned(mk("mm", "d")) - 30) < 1e-9);
  const d = mk("mm", "t * 2");
  keepSizes(d, "mm", "in");
  d.units = "in";
  check("the turn's variable stays a plain number when the unit changes", d.variables[0].expr === "15" && Math.abs(turned(d) - 30) < 1e-9, d.variables[0].expr);
}

// A freeform point moved by a formula with a plain length in it: the move's own record of its formula (its History
// line, its retype box) says what the step follows after the unit changes - it kept "w + 1", 1 inch once retyped.
{
  const move = { op: "Move point", n: 1, d: 6, moves: [[0, 0, 0, 1]], key: "k", expr: "w + 1", fid: "m1" };
  const d = {
    format: "super", version: 2, name: "t", units: "mm",
    variables: [{ name: "w", expr: "5" }],
    features: [
      { id: "f1", name: "Freeform 01", type: "freeform", cage: { verts: [[0, 0, 0]], faces: [] }, follow: [{ moves: [[0, 0, 0, 1]], distance: 6, at: 6, key: "k", id: "m1" }], exprs: { "follow.0.distance": "w + 1" }, log: [move] },
      { id: "e1", name: "Edit Freeform 01", type: "freeformEdit", target: "f1", patch: {}, exprs: { "patch.follow.0.distance": "w / 2 + 3" }, log: [{ ...move, expr: "w / 2 + 3" }] },
    ],
  } as unknown as ProjectDoc;
  keepSizes(d, "mm", "in");
  const said = d.features.map((f) => [(f as any).log[0].expr, Object.values(f.exprs ?? {})[0]]);
  check("a freeform move's record of its formula is the formula it follows after the unit changes", said.every(([a, b]) => a === b), JSON.stringify(said));
}

// An inch project's min() or max() whose plain number decides it only in the other unit: min(t, 1) with t = 3/8 in is
// 3/8 in, and stays so in mm and back. (Its value did not change at twice the inch, so it was left as it was, said to
// be lost, and came to 1 mm.)
{
  const d = {
    format: "super", version: 2, name: "t", units: "in",
    variables: [{ name: "t", expr: "3/8" }, { name: "g", expr: "min(t, 1)" }, { name: "h", expr: "max(1/2, t) + 1" }],
    features: [{ id: "e1", name: "Extrude 01", type: "extrude", exprs: { distance: "min(t, 1) * 2" } }],
  } as unknown as ProjectDoc;
  const read = (u: Units) => {
    setUnits(u);
    setVariables(d.variables);
    return [evaluate("g"), evaluate("h"), evaluate((d.features[0] as any).exprs.distance)];
  };
  const want = [0.375 * 25.4, 1.5 * 25.4, 0.75 * 25.4];
  const lost: number[] = [];
  const got: (number | null)[][] = [];
  let at: Units = "in";
  for (const u of ["mm", "in", "cm", "in"] as Units[]) {
    lost.push(keepSizes(d, at, u).lost);
    at = u;
    d.units = u;
    got.push(read(u));
  }
  check(
    "min(t, 1) and max(1/2, t) + 1 in an inch project keep their sizes in mm, cm and back, none said to be lost",
    lost.every((n) => n === 0) && got.every((g) => g.every((v, i) => v !== null && Math.abs(v - want[i]) < 1e-9)),
    JSON.stringify([lost, got, d.variables]),
  );
}

setUnits("mm");
process.exit(failed ? 1 : 0);
