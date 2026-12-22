// Run: npx tsx tests/sketchmore.test.ts
// The sketch's newer tools: Collinear, how many sizes a sketch still wants, and the curves added with them.
import type { SketchConstraint, SketchEntity } from "../src/doc/types";
import { addForUser, applicable, definedCurves, endFrame, measureConstraint, setValueStrict, solve, withLeads } from "../src/sketch/constraints";
import { entityPrims, splinePoints } from "../src/sketch/curves";
import { readFileSync } from "node:fs";
import opentype from "opentype.js";
import { alongPath, textOutlines } from "../src/sketch/textLayout";
import { entityPolylines } from "../src/sketch/curves";
import { conicPoint, conicSpline, equationSpline, formula } from "../src/sketch/equation";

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


// --- Smooth (G2): a spline runs on out of an arc with no kink and no jump in its bend.
{
  // An arc of radius 10 round the origin, a quarter from (10,0) to (0,10); a spline from its end, wandering off.
  const arc: SketchEntity = { id: "arc", kind: "arc", a: [10, 0], m: [Math.SQRT1_2 * 10, Math.SQRT1_2 * 10], b: [0, 10] };
  const sp: SketchEntity = { id: "sp", kind: "spline", points: [[0, 10], [-7, 8], [-11, 3]], closed: false, mode: "fit" };
  check("Smooth is offered for a spline with an arc, not for two lines", applicable("smooth", [], [arc, sp]) && !applicable("smooth", [], [L("a", [0, 0], [1, 0]), L("b", [1, 0], [2, 1])]));
  const built = buildConstraints("smooth", [], [arc, sp]);
  check("it joins the ends that meet (the arc's b and the spline's first point)", built.length === 1 && built[0].pts?.[0].p === "b" && built[0].pts?.[1].p === "k0", built);
  const lead = withLeads([arc, sp], built);
  const sp1 = lead[1] as Extract<SketchEntity, { kind: "spline" }>;
  check("the spline gets a lead point at that end, where it headed anyway (its shape unchanged)", !!sp1.ends?.[0] && !sp1.ends[1] && JSON.stringify(splinePoints(sp1.points, false, "fit", 16, sp1.ends)) === JSON.stringify(splinePoints(sp.points, false, "fit")), sp1.ends);
  const r = addForUser(lead, [{ id: "f", type: "fix", pts: [{ e: "arc", p: "a" }, { e: "arc", p: "b" }] }, { id: "d", type: "dim", curves: ["arc"], prop: "radius", value: 10 }], built, "arc");
  const [a2, s2] = r.result.entities;
  const fa = endFrame(a2, "b")!;
  const fs = endFrame(s2, "k0")!;
  check("it goes in", r.ok, r);
  check("the two meet", Math.hypot(fa.at[0] - fs.at[0], fa.at[1] - fs.at[1]) < 1e-6, [fa.at, fs.at]);
  check("leaving the join opposite ways (no kink)", fa.t[0] * fs.t[0] + fa.t[1] * fs.t[1] < -0.999999, [fa.t, fs.t]);
  check("with the same bend (1/10) running on from the arc", Math.abs(fs.k + fa.k) < 1e-5 && Math.abs(Math.abs(fs.k) - 0.1) < 1e-5, [fa.k, fs.k]);
  const s2p = (s2 as Extract<SketchEntity, { kind: "spline" }>).points;
  check("the spline's own points stay about where they were (the lead point does the bending)", s2p.every((p, i) => Math.hypot(p[0] - sp.points[i][0], p[1] - sp.points[i][1]) < 0.1), s2p);
  // The drawn curve itself: sampled, its turning near the join matches the arc's.
  const pr = entityPrims(s2)[0] as any;
  const q = pr.pts as [number, number][];
  const ang = (i: number) => Math.atan2(q[i + 1][1] - q[i][1], q[i + 1][0] - q[i][0]);
  const seg = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]);
  check("the drawn spline starts bending like the arc", Math.abs((ang(1) - ang(0)) / seg - 0.1) < 0.02, (ang(1) - ang(0)) / seg);
  check("its shape turns into an exact curve (lead point kept for the kernel)", !!pr.ctrl?.ends?.[0]);
}

// --- Smooth (G2) between two splines: one runs on into the other, same way and same bend.
{
  const s1: SketchEntity = { id: "s1", kind: "spline", points: [[0, 0], [8, 6], [16, 4], [22, 9]], closed: false, mode: "fit" };
  const s2: SketchEntity = { id: "s2", kind: "spline", points: [[22, 9], [28, 2], [36, 6]], closed: false, mode: "fit" };
  check("Smooth is offered for two splines that meet end to end", applicable("smooth", [], [s1, s2]));
  const built = buildConstraints("smooth", [], [s1, s2]);
  check("…joining the first's last point to the second's first", built.length === 1 && built[0].pts?.[0].p === "k3" && built[0].pts?.[1].p === "k0", built);
  const fixAll = (id: string, n: number): SketchConstraint => ({ id: `f${id}`, type: "fix", pts: Array.from({ length: n }, (_, i) => ({ e: id, p: `k${i}` })) });
  const r = addForUser(withLeads([s1, s2], built), [fixAll("s1", 4)], built, "s1");
  const f1 = endFrame(r.result.entities[0], "k3")!;
  const f2 = endFrame(r.result.entities[1], "k0")!;
  check("it goes in, the first held still", r.ok, r);
  check("the two meet", Math.hypot(f1.at[0] - f2.at[0], f1.at[1] - f2.at[1]) < 1e-6, [f1.at, f2.at]);
  check("no kink at the join", f1.t[0] * f2.t[0] + f1.t[1] * f2.t[1] < -0.999999, [f1.t, f2.t]);
  check("the same bend running on", Math.abs(f1.k + f2.k) < 1e-5 && Math.abs(f1.k) > 1e-3, [f1.k, f2.k]);
}

// --- Smooth with a line: the spline leaves it straight (no bend at the join).
{
  const line = L("ln", [-10, 0], [0, 0]);
  const sp: SketchEntity = { id: "sp", kind: "spline", points: [[0, 0], [6, 3], [12, 0]], closed: false, mode: "fit" };
  const built = buildConstraints("smooth", [], [line, sp]);
  const r = addForUser(withLeads([line, sp], built), [{ id: "f", type: "fix", pts: [{ e: "ln", p: "a" }, { e: "ln", p: "b" }] }], built, "ln");
  const fs = endFrame(r.result.entities[1], "k0")!;
  check("a spline smooth to a line: along it, unbent at the join", r.ok && Math.abs(fs.t[1]) < 1e-6 && fs.t[0] > 0 && Math.abs(fs.k) < 1e-6, fs);
}

// --- Conic: between two ends, heading for the corner; rho 0.5 is a parabola.
{
  const a: [number, number] = [0, 0];
  const apex: [number, number] = [10, 10];
  const b: [number, number] = [20, 0];
  const c = conicSpline("cn", a, apex, b, 0.5) as Extract<SketchEntity, { kind: "spline" }>;
  check("a conic is a spline from one end to the other", c.points[0][0] === 0 && c.points[c.points.length - 1][0] === 20 && !c.closed);
  // A parabola through (0,0), (20,0) with tangents meeting at (10,10): y = x(20-x)/20, top 5 at x = 10.
  const prim = entityPrims(c)[0] as any;
  const worst = Math.max(...(prim.pts as [number, number][]).map(([x, y]) => Math.abs(y - (x * (20 - x)) / 20)));
  check("rho 0.5: the drawn curve is the parabola (within 0.01)", worst < 0.01, worst);
  const s0 = endFrame(c, "k0")!;
  check("…leaving its start straight for the corner", Math.abs(s0.t[0] - Math.SQRT1_2) < 1e-3 && Math.abs(s0.t[1] - Math.SQRT1_2) < 1e-3, s0.t);
  const full = conicPoint(a, apex, b, 0.8, 0.5);
  const flat = conicPoint(a, apex, b, 0.2, 0.5);
  check("more rho runs nearer the corner, less runs flatter", full[1] > 5 && flat[1] < 5, [full, flat]);
  // rho = 1/(1+sqrt2) on a square corner: a quarter circle.
  const q = conicSpline("q", [10, 0], [10, 10], [0, 10], 1 / (1 + Math.SQRT2)) as Extract<SketchEntity, { kind: "spline" }>;
  const qp = (entityPrims(q)[0] as any).pts as [number, number][];
  const off = Math.max(...qp.map(([x, y]) => Math.abs(Math.hypot(x, y) - 10)));
  check("rho 0.414 on a square corner: a quarter circle (within 0.01)", off < 0.01, off);
  check("no conic when its three points lie on a line, or rho is 0 or 1", conicSpline("x", a, [10, 0], b, 0.5) === null && conicSpline("x", a, apex, b, 1) === null);
}

// --- Equation curves.
{
  check("formulas read: 2t+1 at 3 is 7", formula("2t+1")(3) === 7);
  check("…powers, brackets, functions: (t+1)^2 + sqrt(16) - cos(0) at 1 is 7", Math.abs(formula("(t+1)^2 + sqrt(16) - cos(0)")(1) - 7) < 1e-12);
  check("…pi, e, min/max/pow, a decimal comma", Math.abs(formula("pi")(0) - Math.PI) < 1e-15 && formula("max(2, pow(t, 2))")(3) === 9 && formula("2,5*t")(2) === 5 && Math.abs(formula("e")(0) - Math.E) < 1e-15);
  check("…-t^2 is minus (t squared)", formula("-t^2")(3) === -9);
  let threw = "";
  try {
    formula("sin(t");
  } catch (err) {
    threw = (err as Error).message;
  }
  check("a bracket left open is said", /bracket/.test(threw), threw);
  try {
    formula("foo(t)");
    threw = "";
  } catch (err) {
    threw = (err as Error).message;
  }
  check("an unknown name is said", /Unknown name/.test(threw), threw);
  const ell = equationSpline("eq", "20*cos(t)", "10*sin(t)", 0, 2 * Math.PI, 48) as Extract<SketchEntity, { kind: "spline" }>;
  check("an ellipse by equation comes back to its start: a closed curve", ell.closed && ell.points.length === 47, ell.points.length);
  const ep = (entityPrims(ell)[0] as any).pts as [number, number][];
  const offE = Math.max(...ep.map(([x, y]) => Math.abs((x / 20) ** 2 + (y / 10) ** 2 - 1)));
  check("…and the drawn curve is on the ellipse (within 0.5%)", offE < 0.005, offE);
  const par = equationSpline("p", "t", "t^2/10", -10, 10, 21) as Extract<SketchEntity, { kind: "spline" }>;
  check("y = x²/10 from -10 to 10: open, through (0,0) and (10,10)", !par.closed && par.points.some((p) => p[0] === 0 && p[1] === 0) && par.points[20][1] === 10);
  let bad = "";
  try {
    equationSpline("b", "t", "ln(t)", -1, 1, 10);
  } catch (err) {
    bad = (err as Error).message;
  }
  check("a curve with no value somewhere is refused, saying where", /No value at t/.test(bad), bad);
}

// --- Text along a curve.
{
  const buf = readFileSync(new URL("../node_modules/@fontsource/roboto/files/roboto-latin-400-normal.woff", import.meta.url));
  const font = (opentype as any).parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  // A half circle of radius 50 over the origin, from the right round to the left (anticlockwise).
  const arc: [number, number][] = [];
  for (let i = 0; i <= 90; i++) arc.push([50 * Math.cos((Math.PI * i) / 90), 50 * Math.sin((Math.PI * i) / 90)]);
  check("a point along a path: a quarter of the way round a half circle", (() => {
    const { p, ang } = alongPath(arc, (50 * Math.PI) / 2);
    return Math.abs(p[0]) < 0.1 && Math.abs(p[1] - 50) < 0.1 && Math.abs(Math.abs(ang) - Math.PI) < 0.05;
  })());
  const es = textOutlines(font, "HELLO", [0, 0], 6, 0, "center", arc);
  const pts = es.flatMap((e) => entityPolylines(e).flat());
  const rs = pts.map(([x, y]) => Math.hypot(x, y));
  check("text along the arc: every letter stands on it (between r 50 and 50 + its height, outside)", rs.every((r) => r > 49.5 && r < 57), [Math.min(...rs), Math.max(...rs)]);
  check("…centred on its middle (as far left as right)", Math.abs(Math.max(...pts.map((p) => p[0])) + Math.min(...pts.map((p) => p[0]))) < 1.5, [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))]);
  const flat = textOutlines(font, "HELLO", [0, 0], 6, 0, "center");
  check("…as many outlines as written straight", es.length === flat.length, [es.length, flat.length]);
  const radii = (o: object) => textOutlines(font, "HELLO", [0, 0], 6, 0, "center", arc, o).flatMap((e) => entityPolylines(e).flat()).map(([x, y]) => Math.hypot(x, y));
  const under = radii({ under: true });
  check("under the curve: inside it, tops on it (r 43…50)", under.every((r) => r > 42.5 && r < 50.5), [Math.min(...under), Math.max(...under)]);
  const gap = radii({ gap: 4 });
  check("a gap of 4: lifted off it by 4", gap.every((r) => r > 53.5 && r < 61), [Math.min(...gap), Math.max(...gap)]);
  const xs = (o: object) => textOutlines(font, "HELLO", [0, 0], 6, 0, "left", undefined, o).flatMap((e) => entityPolylines(e).flat()).map((p) => p[0]);
  check("letter spacing 2: four gaps of 2 wider", Math.abs(Math.max(...xs({ spacing: 2 })) - Math.max(...xs({})) - 8) < 0.05);
  const shifted = textOutlines(font, "HELLO", [0, 0], 6, 0, "left", arc, { shift: 10 }).flatMap((e) => entityPolylines(e).flat());
  const plain = textOutlines(font, "HELLO", [0, 0], 6, 0, "left", arc).flatMap((e) => entityPolylines(e).flat());
  check("moved along it: further round (from the left end on)", Math.max(...shifted.map((p) => p[0])) > Math.max(...plain.map((p) => p[0])) + 2);
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
