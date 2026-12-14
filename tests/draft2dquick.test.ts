// 2D design's tools that work at once: Trim and Extend with every object an edge (a click, or the scissors dragged
// across several), Offset with its distance beside the pointer, Mirror and Break with nothing asked that need not be.
// The commands run with their answers scripted, as tests/draft2dcmd.test.ts has them.
import { Cancel, findCommand, type Ask, type Ctx } from "../src/draft2d/commands";
import { cutOutMany, extensionOf, fenceHits, pathLength, spanPart, trimSpan } from "../src/draft2d/ops";
import { emptyDraft, type Draft2D, type Ent2D, type V2 } from "../src/draft2d/types";
import { distTo, linearDir } from "../src/draft2d/geom";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  ok ? passed++ : failed++;
  console.log(ok ? "ok  " : "FAIL", name, typeof info === "string" ? info : JSON.stringify(info));
};
const near = (a: number, b: number, t = 1e-6) => Math.abs(a - b) <= t;

type Asked = { kind: string; prompt: string; o: Record<string, unknown> | undefined };
/**
 * A command run with its answers given in order: points [x,y], words, numbers, objects ({pick: id, at, shift?}), a
 * path dragged ({fence: points, shift?}), a point with a number ({p, value}), null (Enter). What it asked is kept.
 */
async function run(d: Draft2D, cmd: string, answers: unknown[], pre: string[] = []): Promise<{ d: Draft2D; said: string[]; asked: Asked[]; steps: number }> {
  const said: string[] = [];
  const asked: Asked[] = [];
  let doc = structuredClone(d);
  let preIds = pre;
  let steps = 0;
  const next = (kind: string, prompt: string, o?: unknown) => {
    asked.push({ kind, prompt, o: o as Record<string, unknown> | undefined });
    if (!answers.length) throw new Error(`no answer left for: ${prompt}`);
    return answers.shift();
  };
  const ent = (id: string) => doc.ents.find((e) => e.id === id)!;
  const ask: Ask = {
    point: async (prompt, o) => next("point", prompt, o) as V2 | string | null,
    select: async (prompt, o) => {
      const v = next("select", prompt, o);
      return v === null ? [] : (v as string[]).map(ent);
    },
    pick: (async (prompt: string, o?: unknown) => {
      const v = next("pick", prompt, o) as { pick: string; at: V2; shift?: boolean } | { fence: V2[]; shift?: boolean } | string | null;
      if (v === null || typeof v === "string") return v;
      if ("fence" in v) return v;
      return { e: ent(v.pick), at: v.at, shift: v.shift };
    }) as Ask["pick"],
    num: async (prompt, o) => next("num", prompt, o) as number | string | null,
    side: async (prompt, o) => next("side", prompt, o) as { p: V2; value: number } | string | null,
    text: async (prompt, o) => next("text", prompt, o) as string | null,
  };
  const mem: Record<string, unknown> = {};
  const c: Ctx = {
    ask,
    d: () => doc,
    commit: (fn) => {
      const n = structuredClone(doc);
      fn(n);
      doc = n;
      steps++;
    },
    say: (m) => said.push(m),
    like: () => ({ layer: doc.current }),
    preselected: () => {
      const out = preIds.map(ent);
      preIds = [];
      return out;
    },
    setSelection: () => {},
    mem,
  };
  try {
    await findCommand(cmd)!.run(c);
  } catch (e) {
    if (!(e instanceof Cancel)) throw e;
    said.push("*Cancel*");
  }
  if (answers.length) said.push(`(${answers.length} answers left over)`);
  return { d: doc, said, asked, steps };
}
const base = emptyDraft();
const line = (id: string, a: V2, b: V2, more: Partial<Ent2D> = {}): Ent2D => ({ id, layer: "0", t: "line", a, b, ...more }) as Ent2D;
const lines = (d: Draft2D) => d.ents.filter((e) => e.t === "line") as (Ent2D & { t: "line" })[];
const has = (d: Draft2D, a: V2, b: V2) => lines(d).some((l) => (near(l.a[0], a[0]) && near(l.a[1], a[1]) && near(l.b[0], b[0]) && near(l.b[1], b[1])) || (near(l.a[0], b[0]) && near(l.a[1], b[1]) && near(l.b[0], a[0]) && near(l.b[1], a[1])));

// A line across three uprights: the everyday trim.
const grid: Draft2D = { ...base, ents: [line("h", [0, 0], [40, 0]), line("v1", [10, -5], [10, 5]), line("v2", [20, -5], [20, 5]), line("v3", [30, -5], [30, 5])] };

// ---- Trim, the quick way
{
  const r = await run(grid, "TRIM", [{ pick: "h", at: [15, 0] }, null]);
  check("TRIM asks for no cutting edges first: the part is the first thing picked", r.asked[0].kind === "pick" && r.asked.every((a) => a.kind !== "select"), r.asked.map((a) => a.kind));
  check("TRIM: the part between the two nearest crossings is gone, the rest stays", has(r.d, [0, 0], [10, 0]) && has(r.d, [20, 0], [40, 0]) && !has(r.d, [0, 0], [40, 0]) && lines(r.d).length === 5, lines(r.d).map((l) => [l.a, l.b]));
  check("TRIM stays on after a cut (asked again), Enter ends it", r.asked.length === 2 && !r.said.includes("*Cancel*"), r.said);

  const two = await run(grid, "TRIM", [{ pick: "h", at: [15, 0] }, { pick: "v3", at: [30, 3] }, null]);
  check("TRIM: one cut after another, each its own undo step", two.steps === 2 && has(two.d, [30, -5], [30, 0]) && !has(two.d, [30, -5], [30, 5]), two.steps);

  // Every kind of line cuts: dashed ones, construction ones, on any layer.
  const kinds: Draft2D = { ...base, ents: [line("h", [0, 0], [40, 0]), line("dash", [10, -5], [10, 5], { linetype: "dashed" }), line("cons", [20, -5], [20, 5], { layer: "Construction" }), { id: "arc", layer: "Hidden", t: "arc", c: [27, 0], r: 3, a0: Math.PI / 2, a1: (3 * Math.PI) / 2 }, { id: "pl", layer: "0", t: "pline", pts: [[35, -5], [35, 5], [38, 5]] }] };
  const k1 = await run(kinds, "TRIM", [{ pick: "h", at: [15, 0] }, null]);
  check("TRIM: a dashed line and a construction line are cutting edges", has(k1.d, [0, 0], [10, 0]) && has(k1.d, [20, 0], [40, 0]), lines(k1.d).map((l) => [l.a, l.b]));
  const k2 = await run(kinds, "TRIM", [{ pick: "h", at: [22, 0] }, null]);
  check("TRIM: an arc is a cutting edge", has(k2.d, [0, 0], [20, 0]) && has(k2.d, [24, 0], [40, 0]), lines(k2.d).map((l) => [l.a, l.b]));
  const k3 = await run(kinds, "TRIM", [{ pick: "h", at: [37, 0] }, null]);
  check("TRIM: a polyline is a cutting edge (the end past it goes)", has(k3.d, [0, 0], [35, 0]) && !has(k3.d, [0, 0], [40, 0]), lines(k3.d).map((l) => [l.a, l.b]));
  // A text and a hatch are not.
  const withText: Draft2D = { ...base, ents: [line("h", [0, 0], [40, 0]), { id: "t", layer: "0", t: "text", p: [15, -1], text: "ABC", h: 3 } as Ent2D, line("v", [30, -5], [30, 5])] };
  const k4 = await run(withText, "TRIM", [{ pick: "h", at: [10, 0] }, null]);
  check("TRIM: a text over the line cuts nothing", has(k4.d, [30, 0], [40, 0]) && lines(k4.d).length === 2, lines(k4.d).map((l) => [l.a, l.b]));

  // Nothing crossing it: the whole line goes.
  const lone: Draft2D = { ...base, ents: [line("a", [0, 0], [40, 0]), line("far", [0, 30], [40, 30])] };
  const w = await run(lone, "TRIM", [{ pick: "a", at: [5, 0] }, null]);
  check("TRIM: a line nothing crosses goes whole", w.d.ents.length === 1 && w.d.ents[0].id === "far", w.d.ents.map((e) => e.id));
  // ... but with cutting edges of one's own it is left alone, and said so.
  const own = await run(lone, "TRIM", ["Cutting edges", ["far"], { pick: "a", at: [5, 0] }, null]);
  check("TRIM with cutting edges chosen: a line they do not cross is left alone", own.d.ents.length === 2 && own.said.some((m) => m.startsWith("Nothing crosses it")), own.said);
  const pre = await run(grid, "TRIM", [{ pick: "h", at: [25, 0] }, null], ["v1", "v3"]);
  check("TRIM with objects picked before: those are the cutting edges (v2 is not)", has(pre.d, [0, 0], [10, 0]) && has(pre.d, [30, 0], [40, 0]) && lines(pre.d).length === 5, lines(pre.d).map((l) => [l.a, l.b]));

  // Shift: the other tool.
  const short: Draft2D = { ...base, ents: [line("s", [0, 0], [3, 0]), line("wall", [10, -5], [10, 5])] };
  const sh = await run(short, "TRIM", [{ pick: "s", at: [2.5, 0], shift: true }, null]);
  check("TRIM with Shift held extends instead", has(sh.d, [0, 0], [10, 0]), lines(sh.d).map((l) => [l.a, l.b]));
  const kw = await run(short, "TRIM", ["Extend", { pick: "s", at: [2.5, 0] }, null]);
  check("TRIM: the option Extend turns it into Extend (and the prompt says so)", has(kw.d, [0, 0], [10, 0]) && kw.asked[1].prompt.startsWith("Extend"), kw.asked.map((a) => a.prompt));
  const un = await run(grid, "TRIM", [{ pick: "h", at: [15, 0] }, "Undo", null]);
  check("TRIM: the option Undo is passed on (asked again after it)", un.asked.length === 3);
}

// ---- The scissors: a path dragged across several parts
{
  const r = await run(grid, "TRIM", [{ fence: [[5, 3], [35, 3]] as V2[] }, null]);
  check("Scissors: every upright the path crosses loses the part it crosses", has(r.d, [10, -5], [10, 0]) && has(r.d, [20, -5], [20, 0]) && has(r.d, [30, -5], [30, 0]) && lines(r.d).length === 4, lines(r.d).map((l) => [l.a, l.b]));
  check("Scissors: all of it one undo step", r.steps === 1, r.steps);
  // Two parts of the same line in one drag: both gone (measured along the line as it was).
  const zig = await run(grid, "TRIM", [{ fence: [[5, 2], [5, -2], [15, -2], [15, 2]] as V2[] }, null]);
  check("Scissors: two parts of one line crossed in one drag are both cut", has(zig.d, [20, 0], [40, 0]) && !lines(zig.d).some((l) => l.a[1] === 0 && l.b[1] === 0 && Math.min(l.a[0], l.b[0]) < 19), lines(zig.d).map((l) => [l.a, l.b]));
  // A drag over nothing changes nothing.
  const none = await run(grid, "TRIM", [{ fence: [[100, 100], [120, 100]] as V2[] }, null]);
  check("Scissors over nothing: nothing changed, no undo step", none.steps === 0 && none.d.ents.length === 4);
  // The preview the screen draws while dragging is what the release cuts.
  const hits = fenceHits(grid.ents, [[5, 3], [35, 3]]);
  check("Scissors: the path's crossings, in the order it meets them", hits.map((h) => h.e.id).join() === "v1,v2,v3", hits.map((h) => h.e.id));
  // Extend with the scissors: every line crossed runs on.
  const stubs: Draft2D = { ...base, ents: [line("a", [0, 0], [3, 0]), line("b", [0, 4], [3, 4]), line("wall", [10, -5], [10, 10])] };
  const ex = await run(stubs, "EXTEND", [{ fence: [[2, -2], [2, 6]] as V2[] }, null]);
  check("Scissors in Extend: every line crossed runs on to the boundary", has(ex.d, [0, 0], [10, 0]) && has(ex.d, [0, 4], [10, 4]) && ex.steps === 1, lines(ex.d).map((l) => [l.a, l.b]));
}

// ---- Extend
{
  const short: Draft2D = { ...base, ents: [line("s", [0, 0], [3, 0]), line("wall", [10, -5], [10, 5])] };
  const r = await run(short, "EXTEND", [{ pick: "s", at: [2.5, 0] }, null]);
  check("EXTEND asks for no boundaries first; a line runs on to a line", r.asked[0].kind === "pick" && has(r.d, [0, 0], [10, 0]), r.asked.map((a) => a.kind));
  const toArc: Draft2D = { ...base, ents: [line("s", [0, 0], [3, 0]), { id: "arc", layer: "0", t: "arc", c: [10, 0], r: 4, a0: Math.PI / 2, a1: (3 * Math.PI) / 2 }] };
  const r2 = await run(toArc, "EXTEND", [{ pick: "s", at: [2.5, 0] }, null]);
  check("EXTEND: a line runs on to an arc", has(r2.d, [0, 0], [6, 0]), lines(r2.d).map((l) => [l.a, l.b]));
  const arcTo: Draft2D = { ...base, ents: [{ id: "arc", layer: "0", t: "arc", c: [0, 0], r: 5, a0: 0, a1: Math.PI / 4 }, line("wall", [-10, 0], [10, 0]), line("up", [0, -10], [0, 10])] };
  const r3 = await run(arcTo, "EXTEND", [{ pick: "arc", at: [3.6, 3.5] }, null]);
  const arc = r3.d.ents.find((e) => e.id === "arc") as Ent2D & { t: "arc" };
  check("EXTEND: an arc runs round to a line (its end, to the upright)", near(arc.a1, Math.PI / 2) && near(arc.a0, 0), arc);
  const far = await run(short, "EXTEND", [{ pick: "s", at: [0.2, 0] }, null]);
  check("EXTEND: an end with nothing ahead of it says so and changes nothing", far.said.some((m) => m.startsWith("It doesn't reach")) && has(far.d, [0, 0], [3, 0]), far.said);
  const sh = await run(grid, "EXTEND", [{ pick: "h", at: [15, 0], shift: true }, null]);
  check("EXTEND with Shift held trims instead", has(sh.d, [0, 0], [10, 0]) && has(sh.d, [20, 0], [40, 0]), lines(sh.d).map((l) => [l.a, l.b]));
  const run1 = extensionOf(short.ents[0], { ...(short.ents[0] as Ent2D & { t: "line" }), b: [10, 0] }) as Ent2D & { t: "line" };
  check("EXTEND's preview is only the run added", !!run1 && run1.a[0] === 3 && run1.b[0] === 10, run1);
}

// ---- The spans themselves: closed shapes
{
  const circle: Ent2D = { id: "c", layer: "0", t: "circle", c: [0, 0], r: 5 };
  const cross = [line("x", [-10, 0], [10, 0]), line("y", [0, -10], [0, 10])];
  const sp = trimSpan(circle, cross, [3.5, 3.5])!;
  check("A circle crossed by two lines: the quarter picked", !sp.whole && near(sp.hi - sp.lo, (Math.PI / 2) * 5), sp);
  const left = cutOutMany(circle, [[sp.lo, sp.hi]]);
  check("... cut out: one arc of three quarters left", left.length === 1 && left[0].t === "arc" && near(pathLength(left[0]), 1.5 * Math.PI * 5), left);
  const part = spanPart(circle, sp.lo, sp.hi)!;
  check("... its preview: the quarter as an arc", part.t === "arc" && near(pathLength(part), (Math.PI / 2) * 5), part);
  const one = trimSpan(circle, [line("t", [5, -10], [5, 10])], [0, 5])!;
  check("A circle touched in one place only: all of it", one.whole, one);
  const two = cutOutMany(circle, [[0, (Math.PI / 2) * 5], [Math.PI * 5, 1.5 * Math.PI * 5]]);
  check("Two quarters cut out of a circle at once: two arcs left", two.length === 2 && two.every((a) => a.t === "arc" && near(pathLength(a), (Math.PI / 2) * 5)), two);
  const box: Ent2D = { id: "r", layer: "0", t: "pline", pts: [[0, 0], [10, 0], [10, 10], [0, 10]], closed: true };
  const cutters = [line("a", [3, -5], [3, 15]), line("b", [7, -5], [7, 15])];
  const bs = trimSpan(box, cutters, [5, 0])!;
  check("A rectangle crossed by two lines: the stretch of its side between them", !bs.whole && near(bs.hi - bs.lo, 4), bs);
  const rest = cutOutMany(box, [[bs.lo, bs.hi]]);
  check("... cut out: one open polyline of the rest (36 long)", rest.length === 1 && rest[0].t === "pline" && !rest[0].closed && near(pathLength(rest[0]), 36), rest);
  const around = trimSpan(box, cutters, [0, 5])!;
  check("... its left side picked: the stretch round its start", near(around.hi - around.lo, 16), around);
  const rest2 = cutOutMany(box, [[around.lo, around.hi]]);
  check("... cut out: the rest in one piece (24 long)", rest2.length === 1 && near(pathLength(rest2[0]), 24), rest2);
  check("Nothing to cut: the object as it was", cutOutMany(box, []).length === 1 && cutOutMany(box, [])[0] === box);
  check("Everything cut: nothing left", cutOutMany(line("l", [0, 0], [10, 0]), [[0, 10]]).length === 0);
}

// ---- Offset
{
  const r = await run(grid, "OFFSET", [{ p: [20, 6], value: 2 }, null], ["h"]);
  check("OFFSET with a line picked before: straight to the side (its distance in the box), no distance asked first", r.asked[0].kind === "side" && has(r.d, [0, 2], [40, 2]), r.asked.map((a) => a.kind));
  check("OFFSET: the distance of the last time is what the box offers (5 the first time)", r.asked[0].o?.def === 5, r.asked[0].o?.def);
  check("OFFSET stays on for the next lines (asked to pick again), Enter ends", r.asked[1].kind === "select" && !r.said.includes("*Cancel*"), r.asked.map((a) => a.kind));
  const again = await run(grid, "OFFSET", [["h"], { p: [20, 6], value: 3 }, ["v1"], { p: [12, 0], value: 3 }, null]);
  check("OFFSET: lines picked (Enter ends the picking), the side clicked - again with the same distance", has(again.d, [0, 3], [40, 3]) && has(again.d, [13, -5], [13, 5]) && again.asked[3].o?.def === 3, [again.asked.map((a) => a.kind), again.asked[3].o?.def]);
  const many = await run(grid, "OFFSET", [{ p: [100, 0], value: 1 }, null], ["v1", "v2", "v3"]);
  check("OFFSET: several lines at once, each to the pointer's side", has(many.d, [11, -5], [11, 5]) && has(many.d, [21, -5], [21, 5]) && has(many.d, [31, -5], [31, 5]) && many.steps === 1, lines(many.d).length);
  const both = await run(grid, "OFFSET", ["Both sides", { p: [20, 6], value: 2 }, null], ["h"]);
  check("OFFSET, both sides: a copy each side", has(both.d, [0, 2], [40, 2]) && has(both.d, [0, -2], [40, -2]), lines(both.d).map((l) => [l.a, l.b]));
  const thr = await run(grid, "OFFSET", ["Through", { p: [20, 7.5], value: 5 }, null], ["h"]);
  check("OFFSET through a point: as far as the point is", has(thr.d, [0, 7.5], [40, 7.5]) && thr.asked[1].o?.value === false, lines(thr.d).map((l) => [l.a, l.b]));
  const zero = await run(grid, "OFFSET", [{ p: [20, 6], value: 0 }, { p: [20, 6], value: 4 }, null], ["h"]);
  check("OFFSET: a distance of 0 is refused and asked again", zero.said.includes("The distance must be more than 0") && has(zero.d, [0, 4], [40, 4]), zero.said);
  const circ: Draft2D = { ...base, ents: [{ id: "c", layer: "0", t: "circle", c: [0, 0], r: 10 }] };
  const cb = await run(circ, "OFFSET", ["Both sides", { p: [20, 0], value: 2 }, null], ["c"]);
  const rs = cb.d.ents.filter((e) => e.t === "circle").map((e) => (e as Ent2D & { t: "circle" }).r).sort((a, b) => a - b);
  check("OFFSET, both sides, a circle: one inside, one outside", JSON.stringify(rs) === "[8,10,12]", rs);
  const none = await run(grid, "OFFSET", [null]);
  check("OFFSET with nothing picked and Enter: put away, nothing changed", none.d.ents.length === 4 && none.asked.length === 1);
}

// ---- Mirror, Break, Move: nothing asked that need not be
{
  const m = await run(grid, "MIRROR", [[0, 10], [40, 10]], ["h"]);
  check("MIRROR: two points and done - the originals kept, no question after", has(m.d, [0, 0], [40, 0]) && has(m.d, [0, 20], [40, 20]) && m.asked.length === 2, m.asked.map((a) => a.prompt));
  const e = await run(grid, "MIRROR", [[0, 10], "Erase originals", [40, 10]], ["h"]);
  check("MIRROR, Erase originals said before the second point: they go", !has(e.d, [0, 0], [40, 0]) && has(e.d, [0, 20], [40, 20]), lines(e.d).map((l) => [l.a, l.b]));
  check("MIRROR's second point is put down by its click (no size asked after)", m.asked[1].o?.now === true, m.asked[1].o);

  const b = await run(grid, "BREAK", [{ pick: "h", at: [12, 0] }, [18, 0]]);
  check("BREAK: the object, then where the gap ends", has(b.d, [0, 0], [12, 0]) && has(b.d, [18, 0], [40, 0]) && b.asked.length === 2, lines(b.d).map((l) => [l.a, l.b]));
  check("BREAK's point is a place only: no length and no angle asked (no point before it, no boxes)", b.asked[1].o?.free === true && b.asked[1].o?.base === undefined, b.asked[1].o);
  const b2 = await run(grid, "BREAK", [{ pick: "h", at: [12, 0] }, "First point", [14, 0], [16, 0]]);
  check("BREAK, first point chosen again: the gap between the two", has(b2.d, [0, 0], [14, 0]) && has(b2.d, [16, 0], [40, 0]) && b2.asked.slice(2).every((a) => a.o?.free === true && a.o?.base === undefined), b2.asked.map((a) => a.o));
  const bp = await run(grid, "BREAKATPOINT", [{ pick: "h", at: [5, 0] }, [15, 0]]);
  check("BREAK AT POINT: the object and one point - split in two there", has(bp.d, [0, 0], [15, 0]) && has(bp.d, [15, 0], [40, 0]) && bp.asked.length === 2 && bp.asked[1].o?.free === true, bp.asked.map((a) => a.kind));

  const mv = await run(grid, "MOVE", [[0, 0], [0, 50]], ["h"]);
  check("MOVE with objects picked before: straight to the base point", mv.asked[0].prompt.startsWith("Base point") && has(mv.d, [0, 50], [40, 50]), mv.asked.map((a) => a.prompt));
  check("MOVE's second point is put down by its click (no size asked after)", mv.asked[1].o?.now === true);
  for (const [cmd, first] of [["COPY", "Base point"], ["ROTATE", "Base point"], ["SCALE", "Base point"], ["MIRROR", "First point of the mirror line"]] as const) {
    const r = await run(grid, cmd, [null], ["h"]).catch((err) => ({ asked: [{ prompt: String(err) }] as Asked[] }));
    check(`${cmd} with objects picked before asks first: ${first}`, r.asked[0].prompt.startsWith(first), r.asked[0].prompt);
  }
  const er = await run(grid, "ERASE", [], ["h", "v1"]);
  check("ERASE with objects picked before: gone at once, nothing asked", er.d.ents.length === 2 && er.asked.length === 0);
  const ro = await run(grid, "ROTATE", [[0, 0], Math.PI / 2], ["h"]);
  check("ROTATE's angle is taken by its click (no size asked after)", ro.asked[1].o?.now === true && has(ro.d, [0, 0], [0, 40]), ro.asked[1].o);
}

// ---- What the look again at release 1.10.37.0 put right
{
  // A linear dimension measures across when its line is put over or under the two points - anywhere between them.
  check("A dimension line under a level line, off its middle: across (not up - that was 0)", linearDir([0, 0], [80, 0], [25, -15]) === "h");
  check("... beside its end, level with it: up", linearDir([0, 0], [80, 0], [100, -5]) === "v");
  check("... beside an upright line: up; over it: across", linearDir([0, 0], [0, 60], [-12, 50]) === "v" && linearDir([0, 0], [0, 60], [3, 70]) === "h");
  check("... a slanting line: under it across, beside it up", linearDir([0, 0], [40, 30], [20, -10]) === "h" && linearDir([0, 0], [40, 30], [-10, 15]) === "v");
  const dl = await run({ ...base, ents: [line("a", [0, 0], [80, 0])] }, "DIMLINEAR", [[0, 0], [80, 0], [25, -15]]);
  const dim = dl.d.ents.find((e) => e.t === "dim") as (Ent2D & { t: "dim" }) | undefined;
  check("DIMLINEAR placed 15 under an 80 line and 15 off its middle: measures across", dim?.dir === "h", dim?.dir);
  check("DIMLINEAR's second point and its line's place are just where they are clicked (no size asked)", dl.asked.slice(1).every((a) => a.o?.free === true), dl.asked.map((a) => a.o?.free));

  // A hatch of lines is where it is drawn: inside its outline, outside its islands.
  const hatch: Ent2D = { id: "h", layer: "0", t: "hatch", pattern: "ansi31", scale: 1, angle: 0, loops: [[[0, 0], [60, 0], [60, 40], [0, 40]], [[20, 10], [40, 10], [40, 30], [20, 30]]] } as Ent2D;
  check("A hatch of lines is picked by a point inside it", distTo(hatch, [10, 20]) === 0);
  check("... not by one in its island, nor outside it", distTo(hatch, [30, 20]) > 5 && distTo(hatch, [80, 20]) > 5, [distTo(hatch, [30, 20]), distTo(hatch, [80, 20])]);

  // Taken out of a group one by one.
  const grouped: Draft2D = { ...base, groups: { g1: { name: "G", selectable: true } }, ents: [line("a", [0, 0], [40, 0], { group: "g1" }), line("b", [0, 20], [40, 20], { group: "g1" }), line("c", [0, 40], [40, 40], { group: "g1" })] };
  const ge = await run(grouped, "GROUPEDIT", [{ pick: "a", at: [20, 0] }, "Remove", ["c"], null]);
  check("GROUP EDIT, Remove: the objects are picked each on its own (one of a group picked all of it, and the group went)", ge.asked.find((a) => a.kind === "select")?.o?.apart === true);
  check("... one taken out, the group stays with the other two", ge.d.ents.filter((e) => e.group === "g1").length === 2 && !!ge.d.groups?.g1, ge.d.ents.map((e) => e.group));
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
