// Run: npx tsx tests/sketchmore.test.ts
// The sketch's newer tools: Collinear, how many sizes a sketch still wants, and the curves added with them.
import type { SketchConstraint, SketchEntity } from "../src/doc/types";
import { addForUser, applicable, definedCurves, measureConstraint, setValueStrict, solve } from "../src/sketch/constraints";

let failed = 0;
const check = (name: string, ok: boolean, info?: unknown) => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(info));
};
// (The buttons' module reaches for the page at import: a do-nothing one is enough here.)
const any: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : any), apply: () => any, construct: () => any, set: () => true });
for (const k of ["document", "window", "localStorage", "navigator", "matchMedia", "requestAnimationFrame", "HTMLElement", "getComputedStyle", "MutationObserver", "location", "sessionStorage", "CustomEvent", "Image", "screen", "innerWidth", "innerHeight", "addEventListener", "removeEventListener", "dispatchEvent", "indexedDB", "caches", "ResizeObserver", "devicePixelRatio", "visualViewport", "history", "Event", "KeyboardEvent", "PointerEvent", "DOMParser", "XMLSerializer", "Blob", "URL", "FileReader"]) if (!(k in globalThis)) (globalThis as any)[k] = any;
(globalThis as any).__APP_VERSION__ = "test";
(globalThis as any).__APP_BUILD__ = "test";
const { buildConstraints } = await import("../src/tools/sketchConstraints");
const L = (id: string, a: [number, number], b: [number, number]): SketchEntity => ({ id, kind: "line", a, b });
const off = (p: number[], a: number[], b: number[]) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  return Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / Math.hypot(dx, dy);
};

// --- Collinear: the two sides of a gap stay on one line.
{
  const es = [L("a", [0, 0], [10, 0]), L("b", [15, 2], [25, 3.5])];
  check("Collinear is offered for two lines, not for a line and a circle", applicable("collinear", [], es) && !applicable("collinear", [], [es[0], { id: "c", kind: "circle", center: [0, 0], radius: 2 }]));
  const built = buildConstraints("collinear", [], es);
  check("Collinear button builds one constraint on the two lines", built.length === 1 && built[0].type === "collinear" && built[0].curves?.join() === "a,b", built);
  const r = addForUser(es, [{ id: "f", type: "fix", pts: [{ e: "a", p: "a" }, { e: "a", p: "b" }] }], built, "a");
  const [, b] = r.result.entities as Extract<SketchEntity, { kind: "line" }>[];
  check("the second line is brought onto the first one's line", r.ok && off(b.a, [0, 0], [10, 0]) < 1e-6 && off(b.b, [0, 0], [10, 0]) < 1e-6, b);
  check("…keeping about its length", Math.abs(Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) - Math.hypot(10, 1.5)) < 0.03 * Math.hypot(10, 1.5), b);
  // Moving the first line moves the second with it.
  const cs: SketchConstraint[] = [...built, { id: "h", type: "horizontal", curves: ["a"] }];
  const moved = solve([L("a", [0, 3], [10, 3]), b], cs, { drag: [{ ref: { e: "a", p: "a" }, to: [0, 3] }] });
  const b2 = moved.entities[1] as Extract<SketchEntity, { kind: "line" }>;
  check("the first line moved up 3: the second follows onto its line", moved.ok && Math.abs(b2.a[1] - 3) < 1e-6 && Math.abs(b2.b[1] - 3) < 1e-6, b2);
}

// --- How many sizes a sketch still wants.
{
  const one = [L("a", [0, 0], [10, 0])];
  const free0 = definedCurves(one, []);
  check("a loose line can still change 4 ways", free0?.free === 4, free0);
  const held: SketchConstraint[] = [
    { id: "f", type: "fix", pts: [{ e: "a", p: "a" }], at: [0, 0] },
    { id: "h", type: "horizontal", curves: ["a"] },
  ];
  check("its start locked and level: 1 more (its length)", definedCurves(one, held)?.free === 1, definedCurves(one, held));
  const all = definedCurves(one, [...held, { id: "d", type: "dim", curves: ["a"], prop: "length", value: 10 }]);
  check("and its length: fully defined, nothing more wanted", all?.free === 0 && all.all, all);
}

// --- Reference sizes: shown, holding nothing.
{
  const es = [L("a", [0, 0], [10, 0])];
  const ref: SketchConstraint = { id: "r", type: "dim", curves: ["a"], prop: "length", value: 10, ref: true };
  const r = solve([L("a", [0, 0], [14, 0])], [ref]);
  check("a reference length holds nothing: the line stays 14 long", r.ok && Math.abs((r.entities[0] as any).b[0] - 14) < 1e-9, r.entities[0]);
  check("…and says what it measures (14)", Math.abs((measureConstraint(ref, [L("a", [0, 0], [14, 0])]) ?? 0) - 14) < 1e-9);
  check("it doesn't count as holding the line: still 4 free ways", definedCurves(es, [ref])?.free === 4, definedCurves(es, [ref]));
  // An angle between two lines, as a reference.
  const two = [L("a", [0, 0], [10, 0]), L("b", [0, 0], [5, 5])];
  const ang: SketchConstraint = { id: "g", type: "dim", curves: ["a", "b"], prop: "angle", value: 30, ref: true };
  check("a reference angle measures 45°", Math.abs((measureConstraint(ang, two) ?? 0) - 45) < 1e-6, measureConstraint(ang, two));
  // Made driving: the drawing then follows its number.
  const drive = setValueStrict([L("a", [0, 0], [14, 0])], [{ ...ref, ref: undefined }, { id: "f", type: "fix", pts: [{ e: "a", p: "a" }], at: [0, 0] }, { id: "h", type: "horizontal", curves: ["a"] }], "r", 20);
  check("made a driving size and set to 20: the line is 20 long", !!drive && Math.abs((drive.result.entities[0] as any).b[0] - 20) < 1e-6, drive?.result.entities[0]);
}

process.exit(failed ? 1 : 0);
