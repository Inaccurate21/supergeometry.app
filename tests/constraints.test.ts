// Run: npx tsx tests/constraints.test.ts
import "./clock";
import assert from "node:assert/strict";
import type { SketchConstraint, SketchEntity } from "../src/doc/types";
import { setValueStrict, solve, sizeOf } from "../src/sketch/constraints";
import { angleLines, chamferConstraints, chamferCorner, filletConstraints, filletCorner } from "../src/sketch/edit";
import { arcFrom3 } from "../src/sketch/curves";

const L = (id: string, a: [number, number], b: [number, number]): SketchEntity => ({ id, kind: "line", a, b });
// A slightly crooked quad that constraints should square up.
const quad = [L("l1", [0, 0], [10.3, 0.4]), L("l2", [10.3, 0.4], [10, 5.2]), L("l3", [10, 5.2], [-0.2, 5]), L("l4", [-0.2, 5], [0, 0])];
const coin = (a: string, pa: string, b: string, pb: string): SketchConstraint => ({ id: a + b, type: "coincident", pts: [{ e: a, p: pa }, { e: b, p: pb }] });
const rect: SketchConstraint[] = [
  coin("l1", "b", "l2", "a"),
  coin("l2", "b", "l3", "a"),
  coin("l3", "b", "l4", "a"),
  coin("l4", "b", "l1", "a"),
  { id: "h1", type: "horizontal", curves: ["l1"] },
  { id: "h2", type: "horizontal", curves: ["l3"] },
  { id: "v1", type: "vertical", curves: ["l2"] },
  { id: "v2", type: "vertical", curves: ["l4"] },
  { id: "fx", type: "fix", pts: [{ e: "l1", p: "a" }], at: [0, 0] },
];

const checks: [string, () => void][] = [
  ["rectangle squares up", () => {
    const r = solve(quad, rect);
    assert.ok(r.ok, `error ${r.error}`);
    const [l1, l2] = r.entities as any[];
    assert.ok(Math.abs(l1.a[1] - l1.b[1]) < 1e-6 && Math.abs(l2.a[0] - l2.b[0]) < 1e-6);
  }],
  ["width dimension drives the rectangle", () => {
    const r = solve(quad, [...rect, { id: "w", type: "dim", curves: ["l1"], prop: "length", value: 25 }, { id: "h", type: "dim", curves: ["l2"], prop: "length", value: 8 }]);
    assert.ok(r.ok, `error ${r.error}`);
    assert.ok(Math.abs(sizeOf(r.entities[0], "length")! - 25) < 1e-6);
    assert.ok(Math.abs(sizeOf(r.entities[1], "length")! - 8) < 1e-6);
  }],
  ["drag a corner keeps it rectangular", () => {
    const base = solve(quad, rect).entities;
    const r = solve(base, rect, { drag: [{ ref: { e: "l2", p: "b" }, to: [20, 12] }] });
    assert.ok(r.ok, `error ${r.error}`);
    const l2 = r.entities[1] as any;
    assert.ok(Math.abs(l2.b[0] - 20) < 0.05 && Math.abs(l2.b[1] - 12) < 0.05, JSON.stringify(l2.b));
  }],
  ["tangent line to circle", () => {
    const es: SketchEntity[] = [{ id: "c", kind: "circle", center: [0, 0], radius: 5 }, L("t", [-10, 6], [10, 7])];
    const r = solve(es, [{ id: "tg", type: "tangent", curves: ["t", "c"] }, { id: "h", type: "horizontal", curves: ["t"] }]);
    assert.ok(r.ok, `error ${r.error}`);
    const t = r.entities[1] as any;
    const c = r.entities[0] as any;
    // Either may move: the line must sit exactly one radius from the centre.
    assert.ok(Math.abs(Math.abs(t.a[1] - c.center[1]) - c.radius) < 1e-5);
  }],
  ["perpendicular + equal", () => {
    const es = [L("a", [0, 0], [10, 1]), L("b", [0, 0], [2, 7])];
    const r = solve(es, [{ id: "p", type: "perpendicular", curves: ["a", "b"] }, { id: "e", type: "equal", curves: ["a", "b"] }, coin("a", "a", "b", "a")]);
    assert.ok(r.ok, `error ${r.error}`);
    assert.ok(Math.abs(sizeOf(r.entities[0], "length")! - sizeOf(r.entities[1], "length")!) < 1e-6);
  }],
];

checks.push(
  ["equal: the first picked line keeps its length", () => {
    const es = [L("p", [0, 0], [10, 0]), L("q", [0, 5], [20, 5])];
    const r = solve(es, [{ id: "e", type: "equal", curves: ["p", "q"] }], { fixed: new Set(["p"]) });
    assert.ok(Math.abs(sizeOf(r.entities[0], "length")! - 10) < 1e-6 && Math.abs(sizeOf(r.entities[1], "length")! - 10) < 1e-6);
  }],
  ["fillet on a joined corner stays tangent after solving", () => {
    const es = [L("h", [0, 0], [20, 0]), L("v", [20, 0], [20, 20])];
    const cs: SketchConstraint[] = [coin("h", "b", "v", "a"), { id: "hh", type: "horizontal", curves: ["h"] }, { id: "vv", type: "vertical", curves: ["v"] }];
    const before = new Set(es.map((e) => e.id));
    const next = filletCorner(es, [20, 0], 4, 1e-6)!;
    const fc = filletConstraints(next, cs, before);
    const r = solve(next, fc);
    assert.ok(r.ok, "solves");
    const arc = r.entities.find((e) => e.kind === "arc") as any;
    const c = arcFrom3(arc.a, arc.m, arc.b)!;
    assert.ok(Math.abs(c.r - 4) < 1e-6 && Math.abs(c.c[0] - 16) < 1e-6 && Math.abs(c.c[1] - 4) < 1e-6, JSON.stringify(c));
  }],
  ["a side's length that a round or bevel cut back goes: the next drag keeps the shape", () => {
    const es = [L("b", [0, 0], [10, 0]), L("r", [10, 0], [10, 10]), L("t", [10, 10], [0, 10]), L("l", [0, 10], [0, 0])];
    const cs: SketchConstraint[] = [coin("b", "b", "r", "a"), coin("r", "b", "t", "a"), coin("t", "b", "l", "a"), coin("l", "b", "b", "a"),
      { id: "h1", type: "horizontal", curves: ["b"] }, { id: "h2", type: "horizontal", curves: ["t"] }, { id: "v1", type: "vertical", curves: ["r"] }, { id: "v2", type: "vertical", curves: ["l"] },
      { id: "fx", type: "fix", pts: [{ e: "l", p: "b" }], at: [0, 0] }, { id: "W", type: "dim", prop: "length", curves: ["b"], value: 10 }, { id: "H", type: "dim", prop: "length", curves: ["l"], value: 10 }];
    for (const [make, keep] of [[filletCorner, filletConstraints], [chamferCorner, chamferConstraints]] as const) {
      const next = make(es, [10, 0], 2, 1e-6)!;
      const fc = keep(next, cs, new Set(es.map((e) => e.id)));
      assert.ok(!fc.some((c) => c.id === "W") && fc.some((c) => c.id === "H"), "the cut side's length goes, the other stays");
      const r = solve(next, fc, { drag: [{ ref: { e: "t", p: "b" }, to: [0, 10.5] }] });
      const b = r.entities.find((e) => e.id === "b") as any;
      assert.ok(r.ok && Math.abs(b.b[0] - 8) < 1e-3, JSON.stringify(b));
    }
  }],
  ["fillet as big as a whole side: not held tangent to the next lines, which meet it at a corner", () => {
    const es = [L("b", [0, 0], [10, 0]), L("r", [10, 0], [10, 10]), L("t", [10, 10], [0, 10]), L("l", [0, 10], [0, 0])];
    const cs: SketchConstraint[] = [coin("t", "b", "l", "a"), { id: "hh", type: "horizontal", curves: ["t"] }, { id: "vv", type: "vertical", curves: ["l"] }];
    const next = filletCorner(es, [10, 0], 10, 1e-6)!;
    const ids = new Set(next.map((e) => e.id));
    const fc = filletConstraints(next, cs.filter((c) => (c.curves ?? []).every((id) => ids.has(id))), new Set(es.map((e) => e.id)));
    assert.ok(!fc.some((c) => c.type === "tangent"), "no tangent");
    const r = solve(next, fc);
    assert.ok(r.ok && JSON.stringify(r.entities.map((e) => (e as any).a.map((v: number) => Math.round(v * 1e6) / 1e6 + 0))) === "[[10,10],[0,10],[0,0]]", JSON.stringify(r.entities));
  }],
  ["angle between lines: second turns about its end nearest the first", () => {
    const es = [L("p", [0, 0], [20, 0]), L("q", [5, 1], [5, 11])];
    const r = angleLines(es, "p", "q", 30)!;
    const q = r.entities[1] as any;
    assert.deepEqual(q.a, [5, 1]);
    const ang = (Math.atan2(q.b[1] - q.a[1], q.b[0] - q.a[0]) * 180) / Math.PI;
    assert.ok(Math.abs(Math.abs(ang) - 30) < 1e-9 || Math.abs(Math.abs(ang) - 150) < 1e-9, `angle ${ang}`);
  }],
);

let failed = 0;
for (const [name, fn] of checks) {
  try {
    fn();
    console.log("ok  ", name);
  } catch (e) {
    failed++;
    console.log("FAIL", name, "-", (e as Error).message);
  }
}

// A new constraint that contradicts an old one replaces it; one that agrees stays alongside.
{
  const { addResolving } = await import("../src/sketch/constraints");
  const l1: any = { id: "l1", kind: "line", a: [0, 0], b: [10, 1] };
  const h: any = { id: "h", type: "horizontal", curves: ["l1"] };
  const v: any = { id: "v", type: "vertical", curves: ["l1"] };
  const r1 = addResolving([l1], [h], [v]);
  if (!r1.result.ok || r1.removed.length !== 1 || r1.removed[0].id !== "h" || !r1.constraints.some((c) => c.id === "v")) throw new Error("vertical should replace horizontal");
  const len: any = { id: "len", type: "dim", curves: ["l1"], prop: "length", value: 10 };
  const r2 = addResolving([l1], [h], [len]);
  if (!r2.result.ok || r2.removed.length || r2.constraints.length !== 2) throw new Error("a length should sit alongside horizontal");
  console.log("ok   contradicting constraint replaces, agreeing one adds");
}
{
  // Strict (what the sketch uses): a contradicting constraint is refused, nothing is taken away.
  const { addStrict } = await import("../src/sketch/constraints");
  const l1 = L("l1", [0, 0], [10, 1]);
  const h: SketchConstraint = { id: "h", type: "horizontal", curves: ["l1"] };
  const v: SketchConstraint = { id: "v", type: "vertical", curves: ["l1"] };
  const r = addStrict([l1], [h], [v]);
  if (r.ok || r.constraints.length !== 1 || r.constraints[0].id !== "h") throw new Error("vertical on a horizontal line should be refused");
  const len: SketchConstraint = { id: "len", type: "dim", curves: ["l1"], prop: "length", value: 12 };
  const r2 = addStrict([l1], [h], [len]);
  if (!r2.ok || r2.constraints.length !== 2) throw new Error("a length should sit alongside horizontal");
  console.log("ok   strict: contradicting constraint refused, agreeing one adds");
}

// Break-it findings, kept as checks.
{
  const { followDrag, setValueStrict, solveFine, constraintError } = await import("../src/sketch/constraints");
  const base = solve(quad, rect).entities;
  // A drag far past what the constraints allow: they still hold exactly (corners stay joined).
  const far = followDrag(base, rect, [{ ref: { e: "l1", p: "a" }, to: [40, 30] }], [[0, 0]]);
  if (constraintError(far.entities, rect) > 1e-6) throw new Error("drag left constraints unmet");
  // A typed value the sketch can't take is refused, nothing moves.
  const tri = [L("t1", [0, 0], [10, 0]), L("t2", [10, 0], [5, 8]), L("t3", [5, 8], [0, 0])];
  const tcs: SketchConstraint[] = [coin("t1", "b", "t2", "a"), coin("t2", "b", "t3", "a"), coin("t3", "b", "t1", "a"),
    { id: "d1", type: "dim", curves: ["t1"], prop: "length", value: 10 }, { id: "d2", type: "dim", curves: ["t2"], prop: "length", value: Math.hypot(5, 8) },
    { id: "d3", type: "dim", curves: ["t3"], prop: "length", value: Math.hypot(5, 8) }];
  if (setValueStrict(tri, tcs, "d1", 100)) throw new Error("a triangle side longer than the other two together should be refused");
  if (!setValueStrict(tri, tcs, "d1", 12)) throw new Error("a possible side length should be taken");
  // Nothing may shrink to nothing to "meet" constraints.
  const l = [L("z", [0, 0], [10, 1])];
  if (solveFine(l, [{ id: "h", type: "horizontal", curves: ["z"] }, { id: "v", type: "vertical", curves: ["z"] }]).ok) throw new Error("horizontal + vertical on one line must not be met by a dot");
  // A fillet keeps its radius when the rectangle is resized, and doesn't fold over.
  const es = [L("h", [0, 0], [20, 0]), L("v", [20, 0], [20, 20])];
  const cs: SketchConstraint[] = [coin("h", "b", "v", "a"), { id: "hh", type: "horizontal", curves: ["h"] }, { id: "vv", type: "vertical", curves: ["v"] }, { id: "fx", type: "fix", pts: [{ e: "h", p: "a" }], at: [0, 0] }];
  const next = filletCorner(es, [20, 0], 4, 1e-6)!;
  const fc = filletConstraints(next, cs, new Set(es.map((e) => e.id)));
  const grown = setValueStrict(next, [...fc, { id: "len", type: "dim", curves: ["h"], prop: "length", value: 16 }], "len", 160);
  if (!grown) throw new Error("growing the filleted side should work");
  const arc = grown.result.entities.find((e) => e.kind === "arc") as any;
  const c = arcFrom3(arc.a, arc.m, arc.b)!;
  if (Math.abs(c.r - 4) > 1e-6 || c.sweep <= 0) throw new Error(`fillet changed: r ${c.r}, sweep ${c.sweep}`);
  // Separate shapes are solved apart: an untouched one doesn't move at all.
  const other = L("o", [100, 100], [110, 100]);
  const r2 = solve([...quad, other], [...rect, { id: "oh", type: "horizontal", curves: ["o"] }], { drag: [{ ref: { e: "l2", p: "b" }, to: [20, 12] }] });
  if (JSON.stringify(r2.entities[4]) !== JSON.stringify(other)) throw new Error("a separate shape moved");
  console.log("ok   break-it findings: exact drags, strict values, no crumbs, fillets keep radius, shapes solved apart");
}

{
  // An angle typed as a huge number of degrees (the field takes up to 1000000000) is that many whole turns and the
  // rest, worked out at once: a closed run of 12 lines given 999999860 degrees at a corner settles quickly at 140.
  const ring: SketchEntity[] = [];
  const rc: SketchConstraint[] = [];
  for (let i = 0; i < 12; i++) {
    const t0 = (i / 12) * 2 * Math.PI;
    const t1 = ((i + 1) / 12) * 2 * Math.PI;
    ring.push(L("r" + i, [50 * Math.cos(t0), 50 * Math.sin(t0)], [50 * Math.cos(t1), 50 * Math.sin(t1)]));
    rc.push(coin("r" + i, "b", "r" + ((i + 1) % 12), "a"));
  }
  rc.push({ id: "ang", type: "dim", curves: ["r0", "r1"], prop: "angle", value: 150, rev: [true, false] });
  const t = performance.now();
  const res = setValueStrict(ring, rc, "ang", 360 * 2777777 + 140);
  const ms = performance.now() - t;
  if (!res) throw new Error("a huge angle that comes to 140 degrees should be taken");
  const [p, q] = res.result.entities as any[];
  const u = [p.a[0] - p.b[0], p.a[1] - p.b[1]];
  const w = [q.b[0] - q.a[0], q.b[1] - q.a[1]];
  const deg = (Math.acos((u[0] * w[0] + u[1] * w[1]) / Math.hypot(u[0], u[1]) / Math.hypot(w[0], w[1])) * 180) / Math.PI;
  if (Math.abs(deg - 140) > 1e-4) throw new Error(`corner came to ${deg} degrees`);
  if (ms > 300) throw new Error(`a huge angle took ${ms.toFixed(0)} ms to solve`);
  console.log(`ok   a huge typed angle solves at once (${ms.toFixed(0)} ms)`);
}

{
  // Tangent on a hole held concentric in a disc: the two do not become one circle (the hole grown to the rim's size
  // and lying on it). The concentric gives way and the hole, its size kept, touches the rim from inside.
  const { addForUser } = await import("../src/sketch/constraints");
  const disc: SketchEntity[] = [{ id: "a", kind: "circle", center: [0, 0], radius: 10 }, { id: "b", kind: "circle", center: [0, 0], radius: 4 }];
  const held: SketchConstraint[] = [{ id: "k", type: "concentric", curves: ["a", "b"] }, { id: "ra", type: "dim", curves: ["a"], prop: "radius", value: 10 }, { id: "rb", type: "dim", curves: ["b"], prop: "radius", value: 4 }];
  const r = addForUser(disc, held, [{ id: "t", type: "tangent", curves: ["a", "b"], inner: true }], "a");
  const [a, b] = r.result.entities as any[];
  if (!r.ok || r.removed.map((c) => c.id).join() !== "k") throw new Error(`expected the concentric to give way, removed ${r.removed.map((c) => c.id)}`);
  if (Math.abs(b.radius - 4) > 1e-6 || Math.abs(a.radius - 10) > 1e-6 || Math.abs(Math.hypot(b.center[0] - a.center[0], b.center[1] - a.center[1]) - 6) > 1e-6) throw new Error(`hole came to ${JSON.stringify(b)}`);
  console.log("ok   tangent on a concentric hole: touches the rim, not laid on it");
}

{
  // The angle between two joined lines typed again (or changed by a variable): the line turns, its length kept. It was
  // met by shrinking the free line towards the corner (45 to 135 left a line of 10 as 0.009).
  const es = [L("a", [0, 0], [10, 0]), L("b", [0, 0], [Math.SQRT1_2 * 10, Math.SQRT1_2 * 10])];
  for (const held of [true, false])
    for (const v of [90, 135, 170, 180]) {
      const cs: SketchConstraint[] = [
        coin("a", "a", "b", "a"),
        ...(held ? [{ id: "f", type: "fix", pts: [{ e: "a", p: "a" }], at: [0, 0] } as SketchConstraint, { id: "h", type: "horizontal", curves: ["a"] } as SketchConstraint] : []),
        { id: "d", type: "dim", curves: ["a", "b"], prop: "angle", value: 45 },
      ];
      const res = setValueStrict(es, cs, "d", v);
      const [p, q] = (res?.result.entities ?? es) as any[];
      const u = [p.b[0] - p.a[0], p.b[1] - p.a[1]];
      const w = [q.b[0] - q.a[0], q.b[1] - q.a[1]];
      const deg = (Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1]) / Math.hypot(u[0], u[1]) / Math.hypot(w[0], w[1])))) * 180) / Math.PI;
      const short = Math.min(Math.hypot(u[0], u[1]), Math.hypot(w[0], w[1]));
      const good = !!res && Math.abs(deg - v) < 1e-5 && short > 9.99;
      if (!good) failed++;
      console.log(good ? "ok  " : "FAIL", `angle between joined lines 45 -> ${v} (${held ? "one held" : "free"}): met, lines kept their length`, good ? "" : `${deg} shortest ${short}`);
    }
}

{
  // An angle between two lines typed as -30 or 270: 30 and 90 the other way round (it was refused as contradicting
  // the sketch, with nothing else on it).
  const { addStrict } = await import("../src/sketch/constraints");
  for (const [v, want] of [[-30, 30], [270, 90], [-200, 160]]) {
    const es = [L("a", [0, 0], [10, 0]), L("b", [0, 0], [7, 7])];
    const r = angleLines(es, "a", "b", v)!;
    const res = addStrict(r.entities, [], [{ id: "d", type: "dim", curves: ["a", "b"], prop: "angle", value: v }], { fixed: new Set(["a"]) });
    const [p, q] = res.result.entities as any[];
    const u = [p.b[0] - p.a[0], p.b[1] - p.a[1]];
    const w = [q.b[0] - q.a[0], q.b[1] - q.a[1]];
    const deg = (Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1]) / Math.hypot(u[0], u[1]) / Math.hypot(w[0], w[1])))) * 180) / Math.PI;
    const good = res.ok && Math.abs(deg - want) < 1e-5;
    if (!good) failed++;
    console.log(good ? "ok  " : "FAIL", `angle between lines typed as ${v}: taken, ${want} degrees`, good ? "" : `ok ${res.ok} ${deg}`);
  }
}

{
  // Perpendicular or Parallel on two lines joined at an end: the second turns round the joint, both keep their length.
  // It turned round its middle and the joint pulled it back (a line of 8 came out 4.7, the other stretched).
  const { addForUser } = await import("../src/sketch/constraints");
  for (const type of ["perpendicular", "parallel"] as const)
    for (const deg of [10, 45, 120, 170])
      for (const end of ["a", "b"] as const) {
        const t = (deg * Math.PI) / 180;
        const far: [number, number] = [10 + 8 * Math.cos(t), 8 * Math.sin(t)];
        const es = [L("a", [0, 0], [10, 0]), end === "a" ? L("b", [10, 0], far) : L("b", far, [10, 0])];
        const cs: SketchConstraint[] = [coin("a", "b", "b", end), { id: "h", type: "horizontal", curves: ["a"] }, { id: "f", type: "fix", pts: [{ e: "a", p: "a" }], at: [0, 0] }];
        const r = addForUser(es, cs, [{ id: "p", type, curves: ["a", "b"] }], "b");
        const [p, q] = r.result.entities as any[];
        const lb = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]);
        const la = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
        const good = r.ok && Math.abs(lb - 8) < 1e-6 && Math.abs(la - 10) < 1e-6;
        if (!good) failed++;
        console.log(good ? "ok  " : "FAIL", `${type} on joined lines ${deg} degrees apart (joined at ${end}): turned round the joint, lengths kept`, good ? "" : `${la} ${lb}`);
      }
}

{
  // A box 20 x 10 with a corner rounded 3: a radius the corner has room for is taken; 12, more than the box is high,
  // is refused where the height is held (the round at the bottom left: the right side keeps its size) and otherwise
  // met with the box grown - never with a side run backwards past its far end, the outline folded over itself.
  const box = [L("s0", [0, 0], [20, 0]), L("s1", [20, 0], [20, 10]), L("s2", [20, 10], [0, 10]), L("s3", [0, 10], [0, 0])];
  const cs: SketchConstraint[] = [coin("s0", "b", "s1", "a"), coin("s1", "b", "s2", "a"), coin("s2", "b", "s3", "a"), coin("s3", "b", "s0", "a"), { id: "h0", type: "horizontal", curves: ["s0"] }, { id: "h2", type: "horizontal", curves: ["s2"] }, { id: "v1", type: "vertical", curves: ["s1"] }, { id: "v3", type: "vertical", curves: ["s3"] }, { id: "d0", type: "dim", curves: ["s0"], prop: "length", value: 20 }, { id: "d1", type: "dim", curves: ["s1"], prop: "length", value: 10 }];
  for (const at of [[0, 0], [20, 10]] as [number, number][]) {
    const out = filletCorner(box, at, 3, 0.01)!;
    const tied = filletConstraints(out, cs, new Set(box.map((e) => e.id)));
    const s = solve(out, tied);
    const rd = tied.find((c) => c.type === "dim" && c.prop === "radius")!;
    const fits = setValueStrict(s.entities, tied, rd.id, 9);
    const folds = setValueStrict(s.entities, tied, rd.id, 12);
    const arc = fits?.result.entities.find((e) => e.kind === "arc") as Extract<SketchEntity, { kind: "arc" }> | undefined;
    const r9 = arc ? arcFrom3(arc.a, arc.m, arc.b)?.r : undefined;
    const backwards = (es: SketchEntity[]) => es.some((e, i) => { const f = s.entities[i]; return e.kind === "line" && f.kind === "line" && (e.b[0] - e.a[0]) * (f.b[0] - f.a[0]) + (e.b[1] - e.a[1]) * (f.b[1] - f.a[1]) < 0; });
    const good = !!fits && r9 !== undefined && Math.abs(r9 - 9) < 1e-6 && (at[0] === 0 ? folds === null : !folds || !backwards(folds.result.entities));
    if (!good) failed++;
    console.log(good ? "ok  " : "FAIL", `a round at the box's corner ${at}: radius 9 taken, radius 12 never folds the outline`, good ? "" : JSON.stringify({ r9, folds: folds?.result.entities }));
  }
}
{
  // A stepped outline 10 wide at the bottom and 4 at the top: the bottom typed 3, narrower than the top. The step
  // turns the other way (a 1 mm overhang) and the size is taken - the outline does not cross itself. (It was refused.)
  const P: [number, number][] = [[0, 0], [10, 0], [10, 5], [4, 5], [4, 10], [0, 10]];
  const es = P.map((p, i) => L("ABCDEF"[i], p, P[(i + 1) % P.length]));
  const cs: SketchConstraint[] = [
    ...es.map((e, i) => coin(e.id, "b", es[(i + 1) % es.length].id, "a")),
    ...["A", "C", "E"].map((id): SketchConstraint => ({ id: "h" + id, type: "horizontal", curves: [id] })),
    ...["B", "D", "F"].map((id): SketchConstraint => ({ id: "v" + id, type: "vertical", curves: [id] })),
    ...([["A", 10], ["B", 5], ["E", 4], ["F", 10]] as [string, number][]).map(([id, v]): SketchConstraint => ({ id: "d" + id, type: "dim", curves: [id], prop: "length", value: v })),
  ];
  const r = setValueStrict(es, cs, "dA", 3);
  const c = r?.result.entities.find((e) => e.id === "C") as Extract<SketchEntity, { kind: "line" }> | undefined;
  const ok = !!c && Math.abs(c.b[0] - c.a[0] - 1) < 1e-6;
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", "a stepped outline's bottom typed narrower than its top: taken, the step turned the other way", c && [c.a, c.b]);
}
{
  // A hook's path: lines and arcs joined end to end and tangent, with sizes. Its middle line made 45 long is met
  // exactly (it was left 0.0006 mm off at each bend), a second solve changes nothing, and a sketch saved as the old
  // solver left it is kept as it is.
  const s45 = 8 * Math.SQRT1_2;
  const A = (id: string, a: [number, number], m: [number, number], b: [number, number]): SketchEntity => ({ id, kind: "arc", a, m, b });
  const es = [L("l1", [0, 30], [0, 0]), A("a1", [0, 0], [8 - s45, -s45], [8, -8]), L("l2", [8, -8], [40, -8]), A("a2", [40, -8], [40 + s45, -s45], [48, 0]), L("l3", [48, 0], [48, 12])];
  const cs: SketchConstraint[] = [
    coin("l1", "b", "a1", "a"), coin("a1", "b", "l2", "a"), coin("l2", "b", "a2", "a"), coin("a2", "b", "l3", "a"),
    ...[["l1", "a1"], ["a1", "l2"], ["l2", "a2"], ["a2", "l3"]].map(([p, q]): SketchConstraint => ({ id: "t" + p + q, type: "tangent", curves: [p, q] })),
    { id: "v1", type: "vertical", curves: ["l1"] }, { id: "h2", type: "horizontal", curves: ["l2"] }, { id: "v3", type: "vertical", curves: ["l3"] },
    { id: "fx", type: "fix", pts: [{ e: "l1", p: "a" }], at: [0, 30] },
    ...([["l1", 30], ["l2", 45], ["l3", 12]] as [string, number][]).map(([id, v]): SketchConstraint => ({ id: "d" + id, type: "dim", curves: [id], prop: "length", value: v })),
    ...["a1", "a2"].map((id): SketchConstraint => ({ id: "r" + id, type: "dim", curves: [id], prop: "radius", value: 8 })),
  ];
  const r = solve(es, cs);
  const end = (r.entities[1] as Extract<SketchEntity, { kind: "arc" }>).b;
  const tip = (r.entities[4] as Extract<SketchEntity, { kind: "line" }>).a;
  const again = solve(r.entities, cs);
  const old: SketchEntity[] = [L("l1", [0, 30], [0, 0]), A("a1", [1.3189380254630123e-8, 3.3028657933642513e-13], [2.3431619036220406, -5.656210848456399], [7.999386145335599, -7.99934040834578]), L("l2", [7.999386146, -7.99934042], [52.999386146, -7.99934042]), A("a2", [52.999386146157214, -7.999340406023044], [58.65561045855235, -5.656152971342416], [60.99871447784065, 0.0001058965816877859]), L("l3", [60.998714487, 0.00010589669815495794], [60.998714487, 12.000105897])];
  // (The old one's bends are kinked by 0.004 degrees: made exact once, moving less than 0.002 mm, then kept.)
  const once = solve(old, cs);
  const flat = (es: SketchEntity[]) => es.flatMap((e) => (e.kind === "line" ? [...e.a, ...e.b] : e.kind === "arc" ? [...e.a, ...e.m, ...e.b] : []));
  const moved = Math.max(...flat(once.entities).map((v, i) => Math.abs(v - flat(old)[i])));
  const kept = solve(once.entities, cs);
  const ok = r.ok && Math.hypot(end[0] - 8, end[1] + 8) < 1e-9 && Math.hypot(tip[0] - 61, tip[1]) < 1e-9 && JSON.stringify(again.entities) === JSON.stringify(r.entities) && once.ok && moved < 2e-3 && JSON.stringify(kept.entities) === JSON.stringify(once.entities);
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", "a hook's tangent bends met exactly, solved again unchanged, an old saved one made exact once then kept", { end, tip, moved });
  // That old one in a saved project: opening it, and building it again, keep it exactly as saved (made exact, the
  // part changed a little on opening). A size typed on it then gives exact bends.
  const { resolveDoc } = await import("../src/doc/params");
  const doc = { features: [{ id: "s", name: "Sketch 1", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: structuredClone(old), constraints: structuredClone(cs) }], variables: [] } as any;
  resolveDoc(doc);
  const open1 = JSON.stringify(doc.features[0].entities);
  resolveDoc(doc);
  const typed = setValueStrict(doc.features[0].entities, cs, "dl2", 50);
  const tip2 = typed && (typed.result.entities[4] as Extract<SketchEntity, { kind: "line" }>).a;
  const ok2 = open1 === JSON.stringify(old) && JSON.stringify(doc.features[0].entities) === JSON.stringify(old) && !!typed && JSON.stringify(solve(typed.result.entities, typed.constraints).entities) === JSON.stringify(typed.result.entities) && !!tip2 && Math.hypot(tip2[0] - 66, tip2[1]) < 1e-9;
  if (!ok2) failed++;
  console.log(ok2 ? "ok  " : "FAIL", "that old hook in a saved project: opened and built again unchanged, a size typed on it exact", { open1: open1 === JSON.stringify(old), tip2 });
}
// How far a line or arc turns from the next at each join of a path that is Tangent there (0: smooth; a fold back
// counts as a turn of 180 degrees).
const kinks = (es: SketchEntity[], cs: SketchConstraint[]) => {
  const by = new Map(es.map((e) => [e.id, e]));
  const away = (e: SketchEntity | undefined, p: string): [number, number] => {
    if (e?.kind === "line") {
      const d = p === "a" ? [e.b[0] - e.a[0], e.b[1] - e.a[1]] : [e.a[0] - e.b[0], e.a[1] - e.b[1]];
      const l = Math.hypot(d[0], d[1]);
      return [d[0] / l, d[1] / l];
    }
    const g = e?.kind === "arc" ? arcFrom3(e.a, e.m, e.b) : null;
    if (!g || e?.kind !== "arc") return [NaN, NaN];
    const q = p === "a" ? e.a : e.b;
    const s = Math.sign(g.sweep) * (p === "a" ? 1 : -1);
    return [(-(q[1] - g.c[1]) / g.r) * s, ((q[0] - g.c[0]) / g.r) * s];
  };
  let worst = 0;
  for (const c of cs) {
    if (c.type !== "coincident" || c.pts?.length !== 2 || c.pts[0].e === c.pts[1].e) continue;
    if (!cs.some((t) => t.type === "tangent" && t.curves?.includes(c.pts![0].e) && t.curves.includes(c.pts![1].e))) continue;
    const [u, v] = c.pts.map((p) => away(by.get(p.e), p.p));
    worst = Math.max(worst, Math.acos(Math.max(-1, Math.min(1, -(u[0] * v[0] + u[1] * v[1])))));
  }
  return worst;
};
{
  // A line drawn on from an arc's end a fifth of a degree off its tangent, then given Tangent: made tangent. (By the
  // gap between the line and the circle alone it counted as met already, and the kink stayed.)
  const { addForUser } = await import("../src/sketch/constraints");
  const t = 0.2 * (Math.PI / 180);
  const es: SketchEntity[] = [{ id: "a", kind: "arc", a: [8, 0], m: [8 * Math.SQRT1_2, 8 * Math.SQRT1_2], b: [0, 8] }, L("l", [0, 8], [-60 * Math.cos(t), 8 - 60 * Math.sin(t)])];
  const cs = [coin("a", "b", "l", "a")];
  const r = addForUser(es, cs, [{ id: "t", type: "tangent", curves: ["a", "l"] }]);
  const k = kinks(r.result.entities, r.constraints);
  const ok = r.ok && k < 1e-6;
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", "a line a fifth of a degree off an arc's tangent, given Tangent, made tangent", { ok: r.ok, kink: k });
}
// A slot: two lines and two half rounds joined tangent, its bottom level, 30 long, the right round R5 typed.
const slot = (x: number, y: number, L0: number, r0: number) => {
  const P = (cx: number, cy: number, t: number): [number, number] => [cx + r0 * Math.cos(t), cy + r0 * Math.sin(t)];
  const es: SketchEntity[] = [
    L("l1", [x, y], [x + L0, y]),
    { id: "a1", kind: "arc", a: P(x + L0, y + r0, -Math.PI / 2), m: P(x + L0, y + r0, 0), b: P(x + L0, y + r0, Math.PI / 2) },
    L("l2", [x + L0, y + 2 * r0], [x, y + 2 * r0]),
    { id: "a2", kind: "arc", a: P(x, y + r0, Math.PI / 2), m: P(x, y + r0, Math.PI), b: P(x, y + r0, 1.5 * Math.PI) },
  ];
  const cs: SketchConstraint[] = [
    coin("l1", "b", "a1", "a"), coin("a1", "b", "l2", "a"), coin("l2", "b", "a2", "a"), coin("a2", "b", "l1", "a"),
    ...[["l1", "a1"], ["a1", "l2"], ["l2", "a2"], ["a2", "l1"]].map(([p, q]): SketchConstraint => ({ id: "t" + p + q, type: "tangent", curves: [p, q] })),
    { id: "len", type: "dim", curves: ["l1"], prop: "length", value: L0 }, { id: "rad", type: "dim", curves: ["a1"], prop: "radius", value: r0 },
    { id: "fx", type: "fix", pts: [{ e: "l1", p: "a" }], at: [x, y] }, { id: "h", type: "horizontal", curves: ["l1"] },
  ];
  return { es, cs };
};
{
  // Its right round typed 1% bigger: every join stays smooth. (With the far round held, the top line was left a fifth
  // of a degree crooked and its join kinked.)
  const { es, cs } = slot(0, 0, 30, 5);
  const r = setValueStrict(es, cs, "rad", 5.05);
  const k = r ? kinks(r.result.entities, r.constraints) : NaN;
  const ok = !!r && k < 1e-6;
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", "a slot's round typed 1% bigger: every join smooth", { kink: k });
}
{
  // A slot 12 long with R2 rounds, the right round typed R8 and then R2 again: refused or a slot again, never a speck
  // of an arc with the line folded back on it.
  const s = slot(100, 50, 12, 2);
  const base = solve(s.es, s.cs);
  const big = setValueStrict(base.entities, s.cs, "rad", 8);
  const back = big && setValueStrict(big.result.entities, big.constraints, "rad", 2);
  const sizes = back ? back.result.entities.map((e) => (e.kind === "arc" ? arcFrom3(e.a, e.m, e.b)?.r ?? 0 : 1)) : [];
  const ok = !!big && (!back || (Math.min(...sizes) > 0.5 && kinks(back.result.entities, back.constraints) < 1e-6));
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", "a slot's round typed R8 then R2 again: no speck of an arc", { back: !!back, sizes });
}

process.exit(failed ? 1 : 0);
