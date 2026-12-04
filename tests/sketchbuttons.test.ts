// Run: npx tsx tests/sketchbuttons.test.ts
// The sketch's constraint buttons, as they build from what is picked:
// - Equal with "Stays put: last picked": the size taken off was the one on the last picked (always every curve but
//   the first), so the last picked took the first's size.
// - Lock on a whole ellipse holds its sizes and its turn; they go with the lock wherever it goes (Move, Rotate,
//   Mirror, Scale, a copy, Unlock from its centre, its mark deleted). A held size whose lock is gone is a size like
//   any other.
// - Tangent on two rounds: from inside or outside is settled as they lie when it is put on, and kept. Two arcs joined
//   end to end: by how they bend at the join. Two of one size: never from inside (one on top of the other).
// - Distance: two lines picked find the gap between them; anything else as before.
import { check, done } from "./kit";
import type { SketchConstraint, SketchEntity } from "../src/doc/types";

// (The buttons' module reaches for the page at import: a do-nothing one is enough here.)
const any: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : any), apply: () => any, construct: () => any, set: () => true });
for (const k of ["document", "window", "localStorage", "navigator", "matchMedia", "requestAnimationFrame", "HTMLElement", "getComputedStyle", "MutationObserver", "location", "sessionStorage", "CustomEvent", "Image", "screen", "innerWidth", "innerHeight", "addEventListener", "removeEventListener", "dispatchEvent", "indexedDB", "caches", "ResizeObserver", "devicePixelRatio", "visualViewport", "history", "Event", "KeyboardEvent", "PointerEvent", "DOMParser", "XMLSerializer", "Blob", "URL", "FileReader"]) if (!(k in globalThis)) (globalThis as any)[k] = any;
// (This app's build fills these in.)
(globalThis as any).__APP_VERSION__ = "test";
(globalThis as any).__APP_BUILD__ = "test";
const C = await import("../src/sketch/constraints");
const S = await import("../src/tools/sketchConstraints");
const X = await import("../src/sketch/edit");
const M = await import("../src/sketch/constraintMarks");
const { arcFrom3 } = await import("../src/sketch/curves");

const L = (id: string, a: [number, number], b: [number, number]): SketchEntity => ({ id, kind: "line", a, b });
const len = (e?: SketchEntity) => (e?.kind === "line" ? Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) : NaN);

{
  // A 10 long with its size, B 20 long with its size; A picked, then B; Equal.
  const ents = [L("A", [0, 0], [10, 0]), L("B", [0, 20], [20, 20])];
  const cons: SketchConstraint[] = [
    { id: "dA", type: "dim", curves: ["A"], prop: "length", value: 10 },
    { id: "dB", type: "dim", curves: ["B"], prop: "length", value: 20 },
  ];
  for (const [anchor, want] of [["A", 10], ["B", 20]] as const) {
    const res = C.addForUser(ents, S.equalKept(cons, ents, anchor), S.buildConstraints("equal", [], ents, ents), anchor);
    const out = new Map(res.result.entities.map((e) => [e.id, e]));
    check(`Equal, ${anchor} staying put: both ${want} long`, res.ok && Math.abs(len(out.get("A")) - want) < 1e-6 && Math.abs(len(out.get("B")) - want) < 1e-6, { A: len(out.get("A")), B: len(out.get("B")) });
  }
}
{
  // A whole ellipse locked: held as it is - its size and its turn too, as a locked circle's size is.
  const E: SketchEntity = { id: "E", kind: "ellipse", center: [0, 0], rx: 10, ry: 5, rotation: 0.3 } as SketchEntity;
  const lock = S.buildConstraints("fix", [], [E], [E]).map((c) => (c.type === "fix" ? { ...c, at: C.pointOf(E, c.pts![0].p)! } : c));
  const wider = C.addStrict([E], lock, [{ id: "rx", type: "dim", curves: ["E"], prop: "rx", value: 30 }]);
  const held = C.definedCurves([E], lock)?.defined.has("E");
  check("a locked ellipse: its size can't be changed, it shows as held", !wider.ok && held === true, { wider: wider.ok && (wider.result.entities[0] as { rx: number }).rx, held });
  const un = S.existingConstraints("fix", lock, [], [E]);
  check("unlocked: all its lock goes", un.length === lock.length, { un: un.length, lock: lock.length });
}
{
  // Two parallel lines 5 apart picked, with a distance already between an end of each: Distance is the gap's, and
  // the one between the ends is not theirs (it showed 11.18 for the gap, and setting the gap deleted it).
  const A = L("A", [0, 0], [10, 0]);
  const B = L("B", [0, 5], [10, 5]);
  const ends: SketchConstraint = { id: "pp", type: "distance", pts: [{ e: "A", p: "a" }, { e: "B", p: "b" }], value: Math.hypot(10, 5) };
  const gap: SketchConstraint = { id: "ll", type: "distance", pts: [], curves: ["A", "B"], value: 5 };
  check("two lines picked: the distance between their ends is not theirs", !S.existingConstraints("distance", [ends], [], [A, B]).length);
  check("...the gap between them is", S.existingConstraints("distance", [ends, gap], [], [A, B]).map((c) => c.id).join() === "ll");
  check("the two ends picked: the distance between them is theirs", S.existingConstraints("distance", [ends, gap], ends.pts!, []).map((c) => c.id).join() === "pp");
}
{
  // Tangent on two circles of a size that overlap: they touch from outside - not one on top of the other (with
  // Equal, centres 8 apart became 0 apart), nor one grown round the other.
  // (As the button puts it on: built from the two picked, the side settled there.) Moved out, not shrunk - the least
  // change summed over both left the second a radius of 4 for 10.
  const circ = (id: string, x: number, r: number): SketchEntity => ({ id, kind: "circle", center: [x, 0], radius: r }) as SketchEntity;
  const tangent = (a: SketchEntity, b: SketchEntity, cons: SketchConstraint[] = []) => {
    const r = C.addForUser([a, b], cons, S.buildConstraints("tangent", [], [a, b], [a, b]), "a");
    const [A, B] = r.result.entities as Extract<SketchEntity, { kind: "circle" }>[];
    return { ok: r.ok, A, B, d: Math.hypot(A.center[0] - B.center[0], A.center[1] - B.center[1]) };
  };
  for (const eq of [true, false]) {
    const { ok, A, B, d } = tangent(circ("a", 0, 10), circ("b", 8, 10), eq ? [{ id: "eq", type: "equal", curves: ["a", "b"] }] : []);
    check(`two circles r 10, 8 apart${eq ? ", Equal" : ""}: Tangent has them touch from outside, each its size`, ok && Math.abs(d - (A.radius + B.radius)) < 1e-6 && Math.abs(A.radius - 10) < 1e-6 && Math.abs(B.radius - 10) < 1e-6, { d, ra: A.radius, rb: B.radius });
  }
  // Two of one size on top of each other, or nearly (a copy dropped on its original, or nudged): from outside too.
  // Taken as nearly touching from inside, they were put exactly one on the other, and kept so.
  for (const dx of [0, 0.001, 0.3, 0.9])
    for (const eq of [false, true]) {
      const { ok, A, B, d } = tangent(circ("a", 0, 10), circ("b", dx, 10), eq ? [{ id: "eq", type: "equal", curves: ["a", "b"] }] : []);
      check(`two circles r 10, ${dx} apart${eq ? ", Equal" : ""}: Tangent has them touch from outside, not one on the other`, ok && Math.abs(d - 20) < 1e-6 && Math.abs(A.radius - 10) < 1e-6 && Math.abs(B.radius - 10) < 1e-6, { d, ra: A.radius, rb: B.radius });
    }
  // A small one mostly inside a big one: it touches it from inside, as before.
  {
    const { ok, A, B, d } = tangent(circ("a", 0, 10), circ("b", 8, 3));
    check("a small circle poking out of a big one: touches it from inside", ok && Math.abs(d - Math.abs(A.radius - B.radius)) < 1e-6 && Math.abs(B.radius - 3) < 1e-6, { d, ra: A.radius, rb: B.radius });
  }
  // Two of about a size, one already touching the inside of the other (an eccentric's hole in its rim): kept so.
  {
    const { ok, A, B, d } = tangent(circ("a", 0, 10), circ("b", 0.5, 9.5));
    check("a 19 mm circle touching the inside of a 20 mm one, Tangent: nothing moves", ok && Math.abs(d - 0.5) < 1e-6 && Math.abs(A.radius - 10) < 1e-6 && Math.abs(B.radius - 9.5) < 1e-6, { d, ra: A.radius, rb: B.radius });
  }
  // ...or nearly so, drawn by hand: it goes to touch the inside, a little way (not out beside the other).
  {
    const b: SketchEntity = { id: "b", kind: "circle", center: [0.3, 0.2], radius: 9.5 } as SketchEntity;
    const { ok, A, B, d } = tangent(circ("a", 0, 10), b);
    check("a 19 mm circle nearly touching the inside of a 20 mm one, Tangent: it touches it from inside, each its size", ok && Math.abs(d - 0.5) < 1e-6 && Math.abs(A.radius - 10) < 1e-6 && Math.abs(B.radius - 9.5) < 1e-6, { d, ra: A.radius, rb: B.radius });
  }
  {
    // Two arcs joined end to end, drawn as one bend going on (R50 into R46, a little off; two arcs of one R20 circle):
    // Tangent has them run on smoothly the same way round - not turned into an S.
    const at = (c: number[], r: number, a: number): [number, number] => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
    const c2 = [50 - 46 * Math.cos(0.05), -46 * Math.sin(0.05)];
    const pairs: [string, SketchEntity, SketchEntity][] = [
      ["R50 into R46", { id: "a", kind: "arc", a: at([0, 0], 50, Math.PI / 2), m: at([0, 0], 50, Math.PI / 4), b: at([0, 0], 50, 0) }, { id: "b", kind: "arc", a: at([0, 0], 50, 0), m: at(c2, 46, -Math.PI / 8), b: at(c2, 46, -Math.PI / 4) }],
      ["two arcs of one R20 circle", { id: "a", kind: "arc", a: at([0, 0], 20, Math.PI), m: at([0, 0], 20, (3 * Math.PI) / 4), b: at([0, 0], 20, Math.PI / 2) }, { id: "b", kind: "arc", a: at([0, 0], 20, Math.PI / 2), m: at([0, 0], 20, Math.PI / 4), b: at([0, 0], 20, 0) }],
    ];
    for (const [what, a, b] of pairs) {
      const join: SketchConstraint = { id: "j", type: "coincident", pts: [{ e: "a", p: "b" }, { e: "b", p: "a" }] };
      const built = S.buildConstraints("tangent", [], [a, b], [a, b]);
      const r = C.addForUser([a, b], [join], built, "a");
      const [ra, rb] = r.result.entities.map((e) => (e.kind === "arc" ? arcFrom3(e.a, e.m, e.b) : null));
      const d = ra && rb ? Math.hypot(ra.c[0] - rb.c[0], ra.c[1] - rb.c[1]) : NaN;
      check(`${what}, joined, Tangent: from inside, the same way round`, built[0].inner === true && r.ok && !!ra && !!rb && Math.abs(d - Math.abs(ra.r - rb.r)) < 1e-6 && Math.abs(ra.r - rb.r) < 5, { inner: built[0].inner, d, ra: ra?.r, rb: rb?.r });
    }
    // Joined with a kink a user would smooth with Tangent: the way round is how they bend at the join - the same way
    // (a bend going on) from inside, opposite ways (an S) from outside. By their sizes, R50 into R46 kinked 10 degrees
    // or more was met from outside: the join was taken off and the second arc thrown far away.
    for (const s of [false, true])
      for (const kink of [10, 20, 40]) {
        const k = (kink * Math.PI) / 180;
        const a: SketchEntity = { id: "a", kind: "arc", a: at([0, 0], 50, Math.PI / 2), m: at([0, 0], 50, Math.PI / 4), b: at([0, 0], 50, 0) };
        // (B starts at A's end, (50, 0), and goes on downwards; its centre turned off the line through A's by the kink.)
        const c2 = s ? [50 + 46 * Math.cos(k), 46 * Math.sin(k)] : [50 - 46 * Math.cos(k), -46 * Math.sin(k)];
        const t0 = s ? Math.PI + k : k;
        const turn = s ? 1 : -1;
        const b: SketchEntity = { id: "b", kind: "arc", a: [50, 0], m: at(c2, 46, t0 + (turn * Math.PI) / 8), b: at(c2, 46, t0 + (turn * Math.PI) / 4) };
        const join: SketchConstraint = { id: "j", type: "coincident", pts: [{ e: "a", p: "b" }, { e: "b", p: "a" }] };
        const built = S.buildConstraints("tangent", [], [a, b], [a, b]);
        const r = C.addForUser([a, b], [join], built, "a");
        const [ea, eb] = r.result.entities;
        const [ra, rb] = [ea, eb].map((e) => (e.kind === "arc" ? arcFrom3(e.a, e.m, e.b) : null));
        const d = ra && rb ? Math.hypot(ra.c[0] - rb.c[0], ra.c[1] - rb.c[1]) : NaN;
        const met = ra && rb ? (s ? d - (ra.r + rb.r) : d - Math.abs(ra.r - rb.r)) : NaN;
        const start = eb.kind === "arc" ? eb.a : [NaN, NaN];
        check(`R50 into R46 ${s ? "the other way round (an S)" : "the same way round"}, kinked ${kink}°, joined, Tangent: from ${s ? "outside" : "inside"}, still joined where it was`, built[0].inner === !s && r.ok && !r.removed.length && Math.abs(met) < 1e-6 && Math.hypot(start[0] - 50, start[1]) < 1e-6 && Math.abs((rb?.r ?? 0) - 46) < 3, { inner: built[0].inner, removed: r.removed.map((c) => c.type), met, start, rb: rb?.r });
      }
  }
  // The way round is the constraint's: made outside, it stays outside wherever the sizes go; made inside, inside.
  const t = (inner?: boolean): SketchConstraint => ({ id: "t", type: "tangent", curves: ["a", "b"], ...(inner === undefined ? {} : { inner }) });
  check("Tangent picked on two alike circles is outside, on a hole in its rim inside", S.buildConstraints("tangent", [], [circ("a", 0, 10), circ("b", 8, 10)])[0].inner === false && S.buildConstraints("tangent", [], [circ("a", 0, 10), circ("b", 0.5, 9.5)])[0].inner === true);
  check("...a line and a circle have no way round", S.buildConstraints("tangent", [], [L("l", [0, 0], [10, 0]), circ("a", 0, 10)])[0].inner === undefined);
  {
    const ents = [circ("a", 0, 10), circ("b", 0.5, 9.5)];
    for (const inner of [undefined, true]) {
      const r = C.solveFine(ents, [t(inner)]);
      const [A, B] = r.entities as Extract<SketchEntity, { kind: "circle" }>[];
      check(`an eccentric saved met from inside${inner ? " (inner)" : " (saved before: no way round kept)"}: solved again, as it was`, r.ok && Math.abs(A.radius - 10) < 1e-9 && Math.abs(B.radius - 9.5) < 1e-9 && Math.abs(B.center[0] - 0.5) < 1e-9, { ra: A.radius, rb: B.radius, bx: B.center[0] });
    }
    const r = C.solveFine([circ("a", 0, 10), circ("b", 0.5, 9.5)], [t(false), { id: "da", type: "dim", curves: ["a"], prop: "radius", value: 10 }, { id: "db", type: "dim", curves: ["b"], prop: "radius", value: 9.5 }]);
    const [A, B] = r.entities as Extract<SketchEntity, { kind: "circle" }>[];
    check("...made outside: outside, the two moved apart", r.ok && Math.abs(Math.hypot(A.center[0] - B.center[0], A.center[1] - B.center[1]) - 19.5) < 1e-6);
  }
  {
    // A compound curve: R50 running on into R46 bending the same way, joined end to end, Tangent from before (no way
    // round kept) - with both radii sized it is solved as it is; without, they stay R50 and R46.
    const at = (c: number[], r: number, a: number): [number, number] => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
    const A: SketchEntity = { id: "a", kind: "arc", a: at([0, 0], 50, Math.PI / 2), m: at([0, 0], 50, Math.PI / 4), b: at([0, 0], 50, 0) };
    const B: SketchEntity = { id: "b", kind: "arc", a: at([4, 0], 46, 0), m: at([4, 0], 46, -Math.PI / 8), b: at([4, 0], 46, -Math.PI / 4) };
    const join: SketchConstraint = { id: "j", type: "coincident", pts: [{ e: "a", p: "b" }, { e: "b", p: "a" }] };
    const sizes: SketchConstraint[] = [{ id: "ra", type: "dim", curves: ["a"], prop: "radius", value: 50 }, { id: "rb", type: "dim", curves: ["b"], prop: "radius", value: 46 }];
    const radii = (es: SketchEntity[]) => es.map((e) => (e.kind === "arc" ? arcFrom3(e.a, e.m, e.b)?.r ?? NaN : NaN));
    for (const [what, cs] of [["sized", [join, t(), ...sizes]], ["not sized", [join, t()]]] as const) {
      const r = C.solveFine([A, B], [...cs]);
      const [ra, rb] = radii(r.entities);
      check(`a compound curve R50 into R46, ${what}: solved as it is`, r.ok && Math.abs(ra - 50) < 1e-6 && Math.abs(rb - 46) < 1e-6, { ok: r.ok, ra, rb });
    }
    check("...picked for Tangent: inside", S.buildConstraints("tangent", [], [A, B])[0].inner === true);
  }
  // The way round goes with a copy.
  {
    const a = circ("a", 0, 10);
    const b = circ("b", 0.5, 9.5);
    const [a2, b2] = [a, b].map((e) => ({ ...X.transformEntity(e, (p) => [p[0] + 50, p[1]]), id: `${e.id}2` }));
    const cc = C.copiedConstraints([t(true)], new Map([["a", "a2"], ["b", "b2"]]), [a, b, a2, b2], () => "t2");
    check("a copy's Tangent touches from inside as its original's does", cc.length === 1 && cc[0].inner === true && JSON.parse(JSON.stringify(cc[0])).inner === true, cc);
  }
}
{
  // A whole ellipse locked, then moved, turned, mirrored or scaled where it is: its lock lets go, with the sizes and
  // the turn it held (the turn left behind turned it back on the next solve; scaled, it was laid flat).
  const E: SketchEntity = { id: "E", kind: "ellipse", center: [10, 0], rx: 20, ry: 5, rotation: Math.PI / 2 } as SketchEntity;
  const lock = S.buildConstraints("fix", [], [E], [E]).map((c) => (c.type === "fix" ? { ...c, at: C.pointOf(E, c.pts![0].p)! } : c));
  const deg = (e: SketchEntity) => (e.kind === "ellipse" ? (e.rotation * 180) / Math.PI : NaN);
  for (const [what, xf] of [
    ["turned 45° about the origin", X.rotateXf([0, 0], Math.PI / 4)],
    ["mirrored across y = x", X.mirrorXf([0, 0], [1, 1])],
    ["scaled 2 times", X.scaleXf([10, 0], 2)],
  ] as const) {
    const moved = X.transformEntity(E, xf);
    const kept = S.letGoOfMoved(lock, new Set(["E"]));
    const r = C.solveFine([moved], kept);
    check(`a locked ellipse ${what}: its lock goes with all it held, and the next solve leaves it be`, !kept.length && r.ok && Math.abs(deg(r.entities[0]) - deg(moved)) < 1e-9, { kept: kept.length, was: deg(moved), now: deg(r.entities[0]) });
  }
  // A locked circle's held size goes the same way (it stayed: the moved circle kept a size held by no lock).
  const O: SketchEntity = { id: "O", kind: "circle", center: [0, 0], radius: 3 } as SketchEntity;
  const olock = S.buildConstraints("fix", [], [O], [O]);
  check("a locked circle moved: its held size goes with its lock", olock.some((c) => c.held) && !S.letGoOfMoved(olock, new Set(["O"])).length);
  check("...a lock on something else stays", S.letGoOfMoved(olock, new Set(["E"])).length === olock.length);
  // Copied: the copy has no lock, and none of what a lock holds (it read Unlock, and could not be turned).
  const K = { ...X.transformEntity(E, X.rotateXf([0, 0], Math.PI / 4)), id: "K" };
  const cc = C.copiedConstraints(lock, new Map([["E", "K"]]), [E, K], () => Math.random().toString(36).slice(2));
  check("a locked ellipse copied: the copy is not locked, nor are its sizes or its turn held", !cc.length && !S.existingConstraints("fix", [...lock, ...cc], [], [K]).length, cc);
  // Unlocked from its centre alone: the sizes and the turn go too.
  const un = S.existingConstraints("fix", lock, [{ e: "E", p: "c" }], []);
  check("a locked ellipse's centre picked: Unlock takes its sizes and its turn with the lock", un.length === lock.length, un.map((c) => c.prop ?? c.type));
  check("...a centre locked by itself takes nothing more", S.existingConstraints("fix", [{ id: "f", type: "fix", pts: [{ e: "E", p: "c" }], at: [10, 0] }], [{ e: "E", p: "c" }], []).length === 1);
  // Its lock mark deleted: the same.
  const fix = lock.find((c) => c.type === "fix")!;
  check("a locked ellipse's lock mark deleted: the sizes and the turn go with it", !S.takenOff(lock, new Set([fix.id])).length);
  const two = [...lock, { ...fix, id: "f2" }];
  check("...with another lock left on its centre, they stay", S.takenOff(two, new Set([fix.id])).length === two.length - 1);
  check("...a size deleted alone takes nothing else", S.takenOff(lock, new Set([lock.find((c) => c.prop === "rx")!.id])).length === lock.length - 1);
  // Its turn is drawn only once its lock is gone - held with no mark, an Angle typed was undone with no word.
  const turns = (cs: SketchConstraint[]) => M.placeMarks([E], cs).filter((m) => m.c.prop === "turn");
  const orphan = lock.filter((c) => c.type !== "fix");
  check("a locked ellipse's turn has no mark of its own; held with no lock, it has one, as an angle", !turns(lock).length && turns(orphan).length === 1 && S.constraintGlyph(turns(orphan)[0].c) === "∠");
}
{
  // Two locked circles of other sizes made Equal: a size a Lock holds does not give way (it is part of the lock).
  const a: SketchEntity = { id: "a", kind: "circle", center: [0, 0], radius: 5 } as SketchEntity;
  const b: SketchEntity = { id: "b", kind: "circle", center: [30, 0], radius: 10 } as SketchEntity;
  const locks = S.buildConstraints("fix", [], [a, b], [a, b]).map((c) => (c.type === "fix" ? { ...c, at: C.pointOf(c.pts![0].e === "a" ? a : b, "c")! } : c));
  const kept = S.equalKept(locks, [a, b], "a");
  const r = C.addForUser([a, b], kept, S.buildConstraints("equal", [], [a, b], [a, b]), "a");
  check("two locked circles made Equal: refused, their held sizes kept", kept.length === locks.length && !r.ok && !r.removed.length, { kept: kept.length, ok: r.ok, removed: r.removed.map((c) => c.prop ?? c.type) });
  // A held size whose lock is gone (a copy of a locked circle had one, a locked circle moved kept its own) is a size
  // like any other, as it is listed and drawn: it gives way to Equal. (It blocked Equal with no lock anywhere, or had
  // the circle that stays put take the other's size.)
  const orphan = (e: SketchEntity, d: number): SketchConstraint => ({ id: `h${e.id}`, type: "dim", curves: [e.id], prop: "diameter", value: d, held: true });
  const radii = (cs: SketchConstraint[], anchor: string) => {
    const res = C.addForUser([a, b], S.equalKept(cs, [a, b], anchor), S.buildConstraints("equal", [], [a, b], [a, b]), anchor);
    return { ok: res.ok, ra: (res.result.entities[0] as { radius: number }).radius, rb: (res.result.entities[1] as { radius: number }).radius };
  };
  {
    const { ok, ra, rb } = radii([orphan(a, 10)], "b");
    check("a circle with a held size and no lock made Equal to one staying put: it takes that one's size", ok && Math.abs(ra - 10) < 1e-6 && Math.abs(rb - 10) < 1e-6, { ok, ra, rb });
  }
  for (const anchor of ["a", "b"]) {
    const { ok, ra, rb } = radii([orphan(a, 10), orphan(b, 20)], anchor);
    const want = anchor === "a" ? 5 : 10;
    check(`two circles with held sizes and no locks made Equal, ${anchor} staying put: both its size`, ok && Math.abs(ra - want) < 1e-6 && Math.abs(rb - want) < 1e-6, { ok, ra, rb });
  }
  // (With the lock there, it stays part of it: a locked circle is not resized for one that is not locked.)
  {
    const lockA = S.buildConstraints("fix", [], [a], [a]).map((c) => (c.type === "fix" ? { ...c, at: C.pointOf(a, "c")! } : c));
    const { ok, ra, rb } = radii(lockA, "b");
    check("...a locked circle made Equal to one staying put: the other takes its size", ok && Math.abs(ra - 5) < 1e-6 && Math.abs(rb - 5) < 1e-6, { ok, ra, rb });
  }
}
{
  // A distance put on a circle's centre and a line, or between two circles' centres (Distance with points picked, the
  // edge-distance boxes): picked whole, it is theirs - lit, to type over or take off.
  const O: SketchEntity = { id: "O", kind: "circle", center: [20, 10], radius: 3 } as SketchEntity;
  const Q: SketchEntity = { id: "Q", kind: "circle", center: [40, 10], radius: 3 } as SketchEntity;
  const line = L("L", [0, 0], [100, 0]);
  const pl: SketchConstraint = { id: "pl", type: "distance", pts: [{ e: "O", p: "c" }], curves: ["L"], value: 10 };
  const pp: SketchConstraint = { id: "pp", type: "distance", pts: [{ e: "O", p: "c" }, { e: "Q", p: "c" }], value: 20 };
  check("a circle and a line picked: the distance from its centre to the line is theirs", S.existingConstraints("distance", [pl, pp], [], [O, line]).map((c) => c.id).join() === "pl");
  check("two circles picked: the distance between their centres is theirs", S.existingConstraints("distance", [pl, pp], [], [O, Q]).map((c) => c.id).join() === "pp");
}
done();
