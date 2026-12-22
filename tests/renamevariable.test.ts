// Run: npx tsx tests/renamevariable.test.ts
// A variable renamed: every formula that used it says the new name, and comes to what it came to before - the
// flange built with variables is the very same flange.
import { readFileSync } from "node:fs";
import { after, bodies, check, done, near, volume } from "./kit";
import { resolveDoc } from "../src/doc/params";
import { nameProblem, renameIn, renameVariable } from "../src/doc/renameVariable";
import type { Feature, ProjectDoc } from "../src/doc/types";
import type { Shape3D } from "replicad";

check("a name alone", renameIn("w", "w", "width") === "width");
check("in a formula, every time", renameIn("w * 2 + sqrt(w) - (w)", "w", "width") === "width * 2 + sqrt(width) - (width)");
check("not inside a longer name", renameIn("w2 + aw + w_in + w", "w", "width") === "w2 + aw + w_in + width");
check("not a unit or a number's e", renameIn("2 mm + m + 1e3 + 2.5e-2 * e", "e", "edge") === "2 mm + m + 1e3 + 2.5e-2 * edge" && renameIn("2 mm + m", "m", "len") === "2 mm + len");
check("capitals count", renameIn("W + w", "w", "x") === "W + x");
check("with its unit beside it", renameIn("bore/2 + 3mm", "bore", "hole") === "hole/2 + 3mm");

const fresh = () => JSON.parse(readFileSync(new URL("./fixtures/flange-variables.json", import.meta.url), "utf8")) as ProjectDoc;
const vol = async (doc: ProjectDoc) => {
  const problems = resolveDoc(doc);
  const r = await after(doc.features as Feature[]);
  return { v: [...bodies().values()].reduce((s, b) => s + volume(b as Shape3D), 0), errors: [...r.errors, ...problems] };
};
const base = await vol(fresh());
const doc = fresh();
const text = () => JSON.stringify({ v: doc.variables, f: doc.features.map((f) => [f.exprs, (f as { constraints?: unknown }).constraints]) });
const uses = (name: string) => (text().match(new RegExp(`[^A-Za-z0-9_.]${name}[^A-Za-z0-9_]`, "g")) ?? []).length;
const before = { bore: uses("bore"), n: uses("n"), od: uses("od") };
const changed = [renameVariable(doc, "bore", "hole_d"), renameVariable(doc, "n", "count"), renameVariable(doc, "od", "outer")];
check("three variables renamed: formulas rewritten for each", changed.every((c) => c > 0), changed.join());
check("the old names are nowhere, the new ones as often as the old were", uses("bore") === 0 && uses("n") === 0 && uses("od") === 0 && uses("hole_d") === before.bore && uses("count") === before.n && uses("outer") === before.od, `${JSON.stringify(before)} -> ${uses("hole_d")}, ${uses("count")}, ${uses("outer")}`);
const now = await vol(doc);
check("the flange is the same flange", !now.errors.length && near(now.v, base.v, 1e-6), `${now.v.toFixed(3)} for ${base.v.toFixed(3)} ${now.errors.join("; ")}`);
doc.variables.find((v) => v.name === "outer")!.expr = "220 mm";
const big = await vol(doc);
check("and still follows its variables under their new names (the outer size made 220)", !big.errors.length && big.v > base.v * 1.5, big.v.toFixed(1));

check("no such variable: nothing done", renameVariable(doc, "nothere", "x") === -1);
check("a name taken is refused", /already/.test(nameProblem(doc, "count", "outer") ?? "") && /capitals/.test(nameProblem(doc, "count", "Outer") ?? ""));
check("a unit, a function or a bad name is refused", !!nameProblem(doc, "count", "mm") && !!nameProblem(doc, "count", "sin") && !!nameProblem(doc, "count", "2x") && !!nameProblem(doc, "count", "a b"));
// A name that is a unit says so (M, mm, cm, in), and a function's name says that: the words about letters and digits
// were all it said.
for (const [name, unit] of [["M", "metres"], ["m", "metres"], ["mm", "millimetres"], ["CM", "centimetres"], ["in", "inches"], ["ft", "feet"], ["deg", "degrees"]]) check(`${name} is refused as a unit`, (nameProblem(doc, "count", name) ?? "").includes(`${name} reads as a unit (${unit}): pick another name`), nameProblem(doc, "count", name));
check("sin is refused as a function", (nameProblem(doc, "count", "sin") ?? "").includes("sin reads as the function sin"));
check("2x is refused for its letters", /^Names use letters/.test(nameProblem(doc, "count", "2x") ?? ""));
check("Mm2 and m_ are fine", nameProblem(doc, "count", "Mm2") === null && nameProblem(doc, "count", "m_") === null);
check("its own name in other capitals is allowed", nameProblem(doc, "count", "Count") === null && nameProblem(doc, "count", "holes") === null);
{
  // A freeform point moved by a variable: its History line and its retype box say the formula from the step's own
  // record of the move - that kept the old name ("Move point = w", and w offered to retype, no longer there).
  const cage = { verts: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], faces: [[0, 1, 2, 3]] };
  const move = { op: "Move point", n: 1, d: 5, moves: [[0, 0, 0, 1]], key: "k", expr: "w", fid: "m1" };
  const d = {
    variables: [{ name: "w", expr: "5" }],
    features: [
      { id: "f1", name: "Freeform 01", type: "freeform", cage, follow: [{ moves: [[0, 0, 0, 1]], distance: 5, at: 5, key: "k", id: "m1" }], exprs: { "follow.0.distance": "w" }, log: [move] },
      { id: "e1", name: "Edit Freeform 01", type: "freeformEdit", target: "f1", patch: {}, exprs: { "patch.follow.0.distance": "w + 1" }, log: [{ ...move, expr: "w + 1" }] },
    ],
  } as unknown as ProjectDoc;
  renameVariable(d, "w", "width");
  const logs = d.features.map((f) => (f as unknown as { log: { expr: string }[] }).log[0].expr);
  check("a freeform move's own record of its formula says the new name", logs.join() === "width,width + 1", logs);
}
// ---- The Variables window, OK pressed with nothing changed: the project as it was, nothing to undo. (A value saved
// with no space before its unit, "10mm", came back "10 mm": a step to undo, and the whole model made again.)
{
  (globalThis as { window?: unknown }).window ??= { setTimeout: () => 0, clearTimeout: () => undefined };
  const { DocStore } = await import("../src/doc/store");
  const { changeVariables } = await import("../src/io/insert");
  const { bareExpr, setUnits } = await import("../src/units");
  void setUnits;
  const rows = (l: { name: string; expr: string }[]) => l.map((x) => ({ was: x.name, name: x.name, value: bareExpr(x.expr), gone: false }));
  for (const units of ["mm", "in"] as const) {
    const store = new DocStore();
    store.openDoc({ ...store.doc, units, variables: [{ name: "w", expr: "10mm" }, { name: "t", expr: "-.5mm" }, { name: "h", expr: "2 in" }, { name: "d", expr: "w*2" }, { name: "a", expr: "30 deg" }] });
    const before = JSON.stringify(store.doc);
    changeVariables({ store, ui: { toast: () => {} } } as never, rows(store.doc.variables));
    check(`${units} project: the Variables window, OK with nothing changed: nothing changes, no undo step`, JSON.stringify(store.doc) === before && !store.canUndo, store.doc.variables);
  }
  // A variable made to use itself through another (w = d / 2, with d = w*2): the message names the loop. (It said
  // "w*2" isn't a valid value for d.) Nothing changes.
  {
    const store = new DocStore();
    store.openDoc({ ...store.doc, variables: [{ name: "c", expr: "w + 1mm" }, { name: "w", expr: "10mm" }, { name: "d", expr: "w*2" }] });
    const before = JSON.stringify(store.doc);
    const said = changeVariables({ store, ui: { toast: () => {} } } as never, rows(store.doc.variables).map((r) => (r.was === "w" ? { ...r, value: "d / 2" } : r)));
    check("w = d / 2 with d = w*2: said that w uses itself, through d", !!said && /w uses itself/.test(said) && /w uses d uses w/.test(said) && JSON.stringify(store.doc) === before, said);
  }
  // Names and values changed and one deleted, all at once: what used the deleted one keeps its size, other variables
  // have its value in their formula, and one step to undo.
  {
    const { evaluate, setVariables } = await import("../src/units");
    const store = new DocStore();
    const ex = { id: "e", name: "e", type: "extrude", source: { kind: "profile", sketch: "s", regions: [] }, distance: 10, exprs: { distance: "w" }, mode: "new" };
    const ey = { ...ex, id: "f", exprs: { distance: "wall * 2" } };
    store.openDoc({ ...store.doc, features: [ex, ey] as never, variables: [{ name: "w", expr: "10" }, { name: "deep", expr: "w * 2 + wall" }, { name: "wall", expr: "3" }] });
    const before = JSON.stringify(store.doc);
    const go = (l: ReturnType<typeof rows>) => changeVariables({ store, ui: { toast: () => {} } } as never, l);
    const [w, deep, wall] = rows(store.doc.variables);
    const no = go([{ ...w, gone: true }, deep, { ...wall, name: "thick", value: "4" }]);
    const d = store.doc;
    const by = (n: string) => d.variables.find((v) => v.name === n)?.expr;
    setVariables(d.variables);
    check("w deleted, wall called thick and 4: deep is still 10 * 2 + it", no === null && d.variables.length === 2 && by("thick") === "4" && evaluate(by("deep") ?? "") === 24, d.variables);
    const fs = d.features as unknown as { exprs?: Record<string, string>; distance: number }[];
    check("the step that used w keeps 10, the one that used wall says thick", fs[0].distance === 10 && !fs[0].exprs?.distance && fs[1].exprs?.distance === "thick * 2", fs);
    store.undo();
    check("one step to undo", JSON.stringify({ ...store.doc, features: store.doc.features }) === before && !store.canUndo);
    const swap = go([{ ...w, name: "wall" }, deep, { ...wall, name: "w" }]);
    check("two names changed over: each keeps its value, formulas follow", swap === null && store.doc.variables[0].name === "wall" && store.doc.variables[0].expr === "10" && store.doc.variables[1].expr === "wall * 2 + w", [swap, store.doc.variables]);
    store.undo();
    const twice = go([{ ...w, name: "wall" }, deep, wall]);
    check("a name that is there already: said, and nothing changed", !!twice && /already/.test(twice) && JSON.stringify(store.doc) === before, twice);
    check("no name at all: said", !!go([{ ...w, name: "" }, deep, wall]) && JSON.stringify(store.doc) === before);
  }
}
{
  // The variables gone (History merged without them): the sketch keeps its sizes as numbers, and nothing is a problem.
  const { withoutVariables } = await import("../src/doc/renameVariable");
  const { resolveDoc } = await import("../src/doc/params");
  const { emptyDoc } = await import("../src/doc/types");
  const s = {
    id: "S", name: "Sketch 01", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, exprs: { "outlineOffsets.0": "w" },
    entities: [{ id: "h", kind: "circle", center: [20, 0], radius: 3 }],
    constraints: [{ id: "d", type: "dim", curves: ["h"], prop: "radius", value: 3, expr: "w" }, { id: "f", type: "fix", pts: [{ e: "h", p: "c" }], at: [20, 0], atExpr: ["w * 6 + 2", null] }],
    repeats: [{ id: "P", src: ["h"], kind: "circular", count: 4, countExpr: "n", at: [0, 0], angle: 360 }],
  } as any;
  const doc = { ...emptyDoc(), variables: [{ name: "w", expr: "3" }, { name: "n", expr: "4" }], features: [s] } as any;
  const before = resolveDoc(doc);
  const was = JSON.stringify(doc.features[0].entities);
  const after = { ...emptyDoc(), features: [withoutVariables(doc.features[0])] } as any;
  const problems = resolveDoc(after);
  check("a sketch of variables without them: no problem, and every curve where it was", !before.length && !problems.length && JSON.stringify(after.features[0].entities) === was && after.features[0].entities.length === 4 && !/xpr/.test(JSON.stringify(after.features[0])), [before, problems]);
}
done();
