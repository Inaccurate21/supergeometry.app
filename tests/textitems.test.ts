// Run: npx tsx tests/textitems.test.ts - a text that can be opened again: its curves keep their letters' names, it
// follows a move, a turn and a scale, and the steps built on it pick the letters it has after its words change.
import { readFileSync } from "node:fs";
import opentype, { type Font } from "opentype.js";
const { parse } = opentype as any;
import { after as afterNow, check, done, extrude, near, rect, sketch, volume, XY } from "./kit";
import type { Feature, RegionRef, SketchEntity, SketchRepeat, SketchText, Vec2 } from "../src/doc/types";
import { applyRepeats } from "../src/sketch/repeat";
import { textOutlines } from "../src/sketch/textLayout";
import { arrangement, materialRegions, regionRef } from "../src/sketch/regions";
import { applySimilar, curvesOfText, followText, picksAfterText, similarOf, textCurveId, textIdOf, textMoved, textOfCurve, textsAfter } from "../src/sketch/textItems";
// Its steps are built as steps made before a body's separate pieces became bodies of their own: what is measured
// here is one body, pieces and all (tests/apartbodies.test.ts has the pieces as bodies).
const after = ((fs: any, ...rest: any[]) => (afterNow as any)(fs.map((f: any) => (typeof f.gen === "number" ? f : { ...f, gen: 8 })), ...rest)) as typeof afterNow;

const font = ((): Font => {
  const b = readFileSync(new URL("../node_modules/@fontsource/roboto/files/roboto-latin-400-normal.woff", import.meta.url));
  return parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
})();

/** A text's curves, as the app makes them. */
const made = (t: SketchText): SketchEntity[] => textOutlines(font, t.text, t.at, t.size, (t.angle * Math.PI) / 180, t.align, (l, n) => textCurveId(t.id, `${l}-${n}`));
const item = (text: string, over: Partial<SketchText> = {}): SketchText => ({ id: "t1", text, font: "roboto", size: 10, align: "left", at: [0, 0], angle: 0, ...over });
const ink = (es: SketchEntity[]) => materialRegions(arrangement(es)).reduce((a, r) => a + r.area, 0);
const geo = (e: SketchEntity) => JSON.stringify({ ...e, id: "" });

// ---------------------------------------------------------------- names
{
  const abc = made(item("ABC"));
  const abd = made(item("ABD"));
  check("every curve is named for its text", abc.every((e) => textIdOf(e.id) === "t1"));
  check("a curve of another kind of name is no text's", textIdOf("abc123") === null && textIdOf("fp-x-1") === null && textIdOf("rp-a-1-b") === null);
  const kept = abc.filter((e) => /^tx-t1-[01]-/.test(e.id));
  check("the letters that stay keep their curves, names and all", kept.length > 0 && kept.every((e) => abd.some((x) => x.id === e.id && geo(x) === geo(e))));
  check("the changed letter's curves are that letter's", abd.filter((e) => /^tx-t1-2-/.test(e.id)).length > 0 && JSON.stringify(abd.filter((e) => /^tx-t1-2-/.test(e.id)).map(geo)) !== JSON.stringify(abc.filter((e) => /^tx-t1-2-/.test(e.id)).map(geo)));
  check("a space is a letter with no curves", made(item("A B")).every((e) => !/^tx-t1-1-/.test(e.id)) && made(item("A B")).some((e) => /^tx-t1-2-/.test(e.id)));
  const plain = textOutlines(font, "ABC", [0, 0], 10);
  check("the same curves as a text without names", plain.length === abc.length && plain.every((e, i) => geo(e) === geo(abc[i])));
  check("it is found by its curve", textOfCurve([item("ABC")], abc[0].id)?.id === "t1" && textOfCurve([item("ABC", { id: "zz" })], abc[0].id) === undefined && textOfCurve(undefined, abc[0].id) === undefined);
}

// ---------------------------------------------------------------- turned
{
  const flat = made(item("Rg8"));
  const turned = made(item("Rg8", { angle: 30, at: [5, -3] }));
  check("a turned text has the same ink", near(ink(flat), ink(turned), ink(flat) * 2e-3), [ink(flat), ink(turned)]);
  const box = (es: SketchEntity[]) => {
    const ps = arrangement(es).regions.flatMap((r) => r.outer.poly);
    return [Math.min(...ps.map((p) => p[0])), Math.max(...ps.map((p) => p[0])), Math.min(...ps.map((p) => p[1])), Math.max(...ps.map((p) => p[1]))];
  };
  const up = box(made(item("Rg8", { angle: 90 })));
  const b0 = box(flat);
  check("turned 90 degrees it runs upward", near(up[3] - up[2], b0[1] - b0[0], 0.05) && near(up[1] - up[0], b0[3] - b0[2], 0.05), [up, b0]);
}

// ---------------------------------------------------------------- moved, turned, scaled as a whole
{
  const t = item("Hi 5", { at: [3, 4], angle: 15 });
  const was = [rect("r", -50, -50, 50, 50), ...made(t)];
  const pivot: Vec2 = [10, -7];
  const th = (40 * Math.PI) / 180;
  const k = 1.5;
  const sim = { a: [k * Math.cos(th), k * Math.sin(th)] as Vec2, b: [0, 0] as Vec2 };
  const off = applySimilar(sim, pivot);
  sim.b = [pivot[0] - off[0] + 2, pivot[1] - off[1] - 1];
  const tf = (e: SketchEntity): SketchEntity => {
    const c = { ...e } as SketchEntity & Record<string, unknown>;
    for (const key of ["a", "b", "m", "center"] as const) if (Array.isArray(c[key])) c[key] = applySimilar(sim, c[key] as Vec2);
    if (Array.isArray(c.points)) c.points = (c.points as Vec2[]).map((p) => applySimilar(sim, p));
    if (typeof c.radius === "number") c.radius = c.radius * k;
    return c;
  };
  const now = was.map((e) => (textIdOf(e.id) ? tf(e) : e));
  const got = similarOf(curvesOfText(was, "t1"), curvesOfText(now, "t1"));
  check("a text moved, turned and scaled is seen as that", !!got && near(got.a[0], sim.a[0], 1e-9) && near(got.a[1], sim.a[1], 1e-9) && near(got.b[0], sim.b[0], 1e-7));
  const after1 = textsAfter([t], was, now);
  const t2 = after1.texts?.[0];
  check("its own numbers follow", !!t2 && after1.plain === 0 && near(t2.size, 15, 1e-6) && near(t2.angle, 55, 1e-6) && near(t2.at[0], applySimilar(sim, t.at)[0], 1e-7), t2);
  // Made again from those numbers, it lies where the moved curves lie.
  const again = made(t2!);
  const a = arrangement(curvesOfText(now, "t1")).regions.map((r) => r.centroid);
  const b = arrangement(again).regions.map((r) => r.centroid);
  check("made again from them, it is where it was moved to", a.length === b.length && a.every((c, i) => Math.hypot(c[0] - b[i][0], c[1] - b[i][1]) < 0.05), [a[0], b[0]]);
  check("the ink is the same too", near(ink(again), ink(curvesOfText(now, "t1")), ink(again) * 5e-3));

  check("untouched, it stays as it is", textsAfter([t], was, [...was]).texts?.[0] === t);
  check("just placed, it stays", textsAfter([t], [rect("r", -50, -50, 50, 50)], was).texts?.[0] === t);
  const gone = textsAfter([t], was, was.filter((e) => !textIdOf(e.id)));
  check("its curves deleted, it is gone", gone.texts === undefined && gone.plain === 0);
  const one = curvesOfText(was, "t1")[0];
  const cut = textsAfter([t], was, was.filter((e) => e !== one));
  check("one curve deleted: plain curves from now on", cut.texts === undefined && cut.plain === 1);
  const bent = textsAfter([t], was, was.map((e) => (e === one ? tf(e) : e)));
  check("one curve moved on its own: plain curves from now on", bent.texts === undefined && bent.plain === 1);
  const mirror = (e: SketchEntity): SketchEntity => {
    const c = { ...e } as SketchEntity & Record<string, unknown>;
    const m = (p: Vec2): Vec2 => [-p[0], p[1]];
    for (const key of ["a", "b", "m", "center"] as const) if (Array.isArray(c[key])) c[key] = m(c[key] as Vec2);
    if (Array.isArray(c.points)) c.points = (c.points as Vec2[]).map(m);
    return c;
  };
  check("a mirror image is no text any more", textsAfter([t], was, was.map((e) => (textIdOf(e.id) ? mirror(e) : e))).plain === 1);
  const moved = textMoved(item("x", { angle: 170 }), { a: [Math.cos(0.5), Math.sin(0.5)], b: [0, 0] });
  check("an angle past half a turn comes round", moved.angle > -180 && moved.angle <= 180 && near(moved.angle, 170 + (0.5 * 180) / Math.PI - 360, 1e-6), moved.angle);
  const two = [t, item("B", { id: "t2", at: [0, 30] })];
  const both = [...was, ...made(two[1])];
  const onlyFirst = textsAfter(two, both, both.map((e) => (textIdOf(e.id) === "t1" ? tf(e) : e)));
  check("of two texts, only the one moved changes", onlyFirst.texts?.length === 2 && onlyFirst.texts[1] === two[1] && near(onlyFirst.texts[0].size, 15, 1e-6));
}

// ---------------------------------------------------------------- the steps built on it
const H = 2;
const refsOf = (es: SketchEntity[], pick: (r: ReturnType<typeof arrangement>["regions"][number]) => boolean): RegionRef[] => arrangement(es).regions.filter(pick).map(regionRef);
const letters = (es: SketchEntity[]): RegionRef[] => materialRegions(arrangement(es)).map(regionRef);
const withRefs = (id: string, refs: RegionRef[], h = H): Feature => ({ ...extrude(id, "s", h), source: { kind: "profile", sketch: "s", regions: refs } }) as Feature;
const vol = async (es: SketchEntity[], f: Feature): Promise<{ v: number; err?: string }> => {
  const { body, err } = await after([sketch("s", XY(), es), f], f.id);
  return { v: volume(body), err };
};

{
  // Every letter picked: every letter of the new words is built.
  const was = made(item("AB"));
  const now = made(item("ABo8"));
  const f = withRefs("E", letters(was));
  const v0 = await vol(was, f);
  check("the text extrudes", !v0.err && near(v0.v, ink(was) * H, ink(was) * H * 5e-3), v0);
  const fs = [sketch("s", XY(), was), f];
  check("the step follows the text", followText(fs, "s", was, now, "t1"));
  const v1 = await vol(now, fs[1]);
  check("words changed: all the new letters are built", !v1.err && near(v1.v, ink(now) * H, ink(now) * H * 1.5e-2), [v1, ink(now) * H]);
  const shorter = made(item("A"));
  const fs2 = [sketch("s", XY(), was), withRefs("E", letters(was))];
  followText(fs2, "s", was, shorter, "t1");
  const v2 = await vol(shorter, fs2[1]);
  check("letters removed: only what is left is built", !v2.err && near(v2.v, ink(shorter) * H, ink(shorter) * H * 5e-3), v2);
  // Another font size and place: still all of it.
  const big = made(item("AB", { size: 25, at: [40, 10], angle: 20 }));
  const fs3 = [sketch("s", XY(), was), withRefs("E", letters(was))];
  followText(fs3, "s", was, big, "t1");
  const v3 = await vol(big, fs3[1]);
  check("bigger, moved and turned: still all of it", !v3.err && near(v3.v, ink(big) * H, ink(big) * H * 5e-3), v3);
}

{
  // One letter picked: that letter, by its place.
  const was = made(item("AiC"));
  const now = made(item("AXC"));
  const second = (es: SketchEntity[]) => refsOf(es, (r) => r.curves.every((id) => /^tx-t1-1-/.test(id)));
  const mid = second(was);
  check("an i is two shapes", mid.length === 2);
  const next = picksAfterText(mid, was, now, "t1");
  const want = second(now);
  check("the second letter picked: the new second letter", !!next && next.length === 1 && near(next[0].a, want[0].a, 1e-9), next);
  const v = await vol(now, withRefs("E", next!));
  check("and it builds", !v.err && near(v.v, want[0].a * H, want[0].a * H * 5e-3), v);
  check("the letter picked is no more: left as it was, to say so", picksAfterText(refsOf(was, (r) => r.curves.every((id) => /^tx-t1-2-/.test(id))), was, made(item("Ai")), "t1") === null);
  check("nothing of the text picked: no change", picksAfterText([regionRef(arrangement([rect("r", 100, 100, 110, 110)]).regions[0])], [rect("r", 100, 100, 110, 110), ...was], [rect("r", 100, 100, 110, 110), ...now], "t1") === null);
  // The island of a letter (the hole of an "o").
  const o1 = made(item("ao"));
  const o2 = made(item("bo"));
  const island = (es: SketchEntity[]) => {
    const solid = new Set(materialRegions(arrangement(es)));
    return arrangement(es).regions.filter((r) => !solid.has(r) && r.curves.every((id) => /^tx-t1-1-/.test(id))).map(regionRef);
  };
  const isl = picksAfterText(island(o1), o1, o2, "t1");
  check("the hole of a letter picked: the same hole", isl === null || (isl.length === 1 && near(isl[0].a, island(o2)[0].a, 1e-9)), isl);
}

{
  // A plate round the letters.
  const plate = rect("r", -5, -5, 60, 15);
  const was = [plate, ...made(item("AB", { at: [2, 0] }))];
  const now = [plate, ...made(item("ABCD", { at: [2, 0] }))];
  const outer = (es: SketchEntity[]) => refsOf(es, (r) => r.curves.includes("r"));
  const f = withRefs("E", outer(was));
  const v0 = await vol(was, f);
  // (The plate is the rectangle less each letter's outline: the islands inside an A or a B are pieces of their own.)
  const plateArea = (es: SketchEntity[]) => outer(es)[0].a;
  check("the plate is one shape, smaller than the rectangle less the ink", outer(was).length === 1 && plateArea(was) < 65 * 20 - ink(was.slice(1)));
  check("a plate with the letters cut out", !v0.err && near(v0.v, plateArea(was) * H, plateArea(was) * H * 2e-3), v0);
  const fs = [sketch("s", XY(), was), f];
  check("the plate's step follows", followText(fs, "s", was, now, "t1"));
  const v1 = await vol(now, fs[1]);
  check("words changed: the plate has the new letters cut out", !v1.err && plateArea(now) < plateArea(was) - 50 && near(v1.v, plateArea(now) * H, plateArea(now) * H * 2e-3), [v1, plateArea(now) * H]);
  // The plate and the letters picked by two steps: both follow, each its own.
  const fs2 = [sketch("s", XY(), was), withRefs("P", outer(was), 1), withRefs("L", letters(was.slice(1)), 3)];
  followText(fs2, "s", was, now, "t1");
  const p = await vol(now, fs2[1]);
  const l = await vol(now, fs2[2]);
  check("plate and letters as two steps: each follows", !p.err && !l.err && near(p.v, plateArea(now), plateArea(now) * 2e-3) && near(l.v, ink(now.slice(1)) * 3, ink(now.slice(1)) * 3 * 1.5e-2), [p, l, plateArea(now), ink(now.slice(1)) * 3]);
  // Every shape picked (a name tag's plate under its letters): the new words' islands are in too, no hole through.
  const every = (es: SketchEntity[]) => refsOf(es, () => true);
  const full = 65 * 20 * H;
  for (const [a, b] of [["Al", "Bob8"], ["AB", "Abo8e"], ["Bob", "Al"]]) {
    const w0 = [plate, ...made(item(a, { at: [2, 0] }))];
    const w1 = [plate, ...made(item(b, { at: [2, 0] }))];
    const fsE = [sketch("s", XY(), w0), withRefs("E", every(w0))];
    followText(fsE, "s", w0, w1, "t1");
    const vE = await vol(w1, fsE[1]);
    check(`every shape picked, ${a} to ${b}: the whole plate`, !vE.err && near(vE.v, full, full * 1e-6), [vE, full]);
    // The letters alone, or a stencil (the plate with the letters out): no island is added.
    const fsL = [sketch("s", XY(), w0), withRefs("L", letters(w0.slice(1)))];
    followText(fsL, "s", w0, w1, "t1");
    const vL = await vol(w1, fsL[1]);
    check(`letters alone, ${a} to ${b}: the new letters, no islands`, !vL.err && near(vL.v, ink(w1.slice(1)) * H, ink(w1.slice(1)) * H * 1.5e-2), [vL, ink(w1.slice(1)) * H]);
    const fsS = [sketch("s", XY(), w0), withRefs("S", outer(w0))];
    followText(fsS, "s", w0, w1, "t1");
    const vS = await vol(w1, fsS[1]);
    check(`stencil, ${a} to ${b}: the plate with the new letters out`, !vS.err && near(vS.v, plateArea(w1) * H, plateArea(w1) * H * 2e-3), [vS, plateArea(w1) * H]);
  }
  // Letters that run off the plate's edge: their pieces on and off it are still the letters.
  {
    const w0 = [plate, ...made(item("Bob", { at: [2, 0] }))];
    const w1 = [plate, ...made(item("Bob8", { at: [2, 0], angle: 90 }))];
    const fsE = [sketch("s", XY(), w0), withRefs("E", every(w0))];
    followText(fsE, "s", w0, w1, "t1");
    const vE = await vol(w1, fsE[1]);
    const area = arrangement(w1).regions.reduce((t, r) => t + r.area, 0);
    check("turned off the plate's edge, every shape picked: every shape built", !vE.err && near(vE.v, area * H, area * H * 2e-3), [vE, area * H]);
  }
  check("a step on another sketch is left alone", !followText([sketch("s", XY(), was), { ...withRefs("E", outer(was)), source: { kind: "profile", sketch: "other", regions: outer(was) } } as Feature], "s", was, now, "t1"));
}

{
  // A row of the name on a strip, its count from a variable: the copies are made again with the new words, and the
  // steps built on them follow, each copy its own.
  const strip = rect("r", -5, -5, 75, 15);
  const withRow = (t: SketchText): { es: SketchEntity[]; rep: SketchRepeat } => {
    const own = made(t);
    const rep: SketchRepeat = { id: "q1", src: own.map((e) => e.id), kind: "linear", count: 3, countExpr: "N", step: [25, 0] };
    return { es: applyRepeats([strip, ...own], [], [rep], true)!.entities, rep };
  };
  const a = withRow(item("Al"));
  const b = withRow(item("Bob"));
  const inkRow = (es: SketchEntity[]) => materialRegions(arrangement(es.filter((e) => e.id !== "r"))).reduce((t, r) => t + r.area, 0);
  const fsE = [sketch("s", XY(), a.es), withRefs("E", refsOf(a.es, () => true))];
  check("the strip's step follows the copies", followText(fsE, "s", a.es, b.es, "t1", { was: [a.rep], now: [b.rep] }));
  const vE = await vol(b.es, fsE[1]);
  check("every shape picked, the name in a row changed: the whole strip", !vE.err && near(vE.v, 80 * 20 * H, 80 * 20 * H * 1e-6), vE);
  const fsL = [sketch("s", XY(), a.es), withRefs("L", letters(a.es.filter((e) => e.id !== "r")))];
  followText(fsL, "s", a.es, b.es, "t1", { was: [a.rep], now: [b.rep] });
  const vL = await vol(b.es, fsL[1]);
  check("the letters of the row picked: every new letter, copies too", !vL.err && near(vL.v, inkRow(b.es) * H, inkRow(b.es) * H * 1.5e-2), [vL, inkRow(b.es) * H]);
  // The first copy's two letters alone: the first copy's first two letters, by place.
  const first = (es: SketchEntity[]) => refsOf(es, (r) => r.curves.every((id) => id.startsWith("rp-q1-1-"))).filter((r) => materialRegions(arrangement(es.filter((e) => e.id.startsWith("rp-q1-1-")))).some((m) => near(m.area, r.a, 1e-6)));
  const fs1 = [sketch("s", XY(), a.es), withRefs("F", first(a.es))];
  followText(fs1, "s", a.es, b.es, "t1", { was: [a.rep], now: [b.rep] });
  const v1 = await vol(b.es, fs1[1]);
  const want1 = ink(made(item("Bob")).filter((e) => !/^tx-t1-2-/.test(e.id)));
  check("the first copy's letters picked: the same letters of the first copy", !v1.err && near(v1.v, want1 * H, want1 * H * 1.5e-2), [v1, want1 * H]);
}

{
  // Raised letters with their top edges bevelled, then the words changed: the letters that stay keep their bevel,
  // a letter that is now another one is not bevelled by guess, and a note says how many edges are gone.
  const H3 = 3;
  const D = 0.15;
  const build = (es: SketchEntity[], words: string) => [{ ...sketch("s", XY(), es), texts: [item(words)] } as Feature, withRefs("E", letters(es), H3)];
  type Built = Awaited<ReturnType<typeof after>>;
  // (The top edges of the letters `keep` says, by their place among the characters.)
  const tops = (r: Built["r"], keep: (l: number) => boolean = () => true) =>
    r.bodies.flatMap((b) =>
      b.edges
        .filter((e) => Math.abs(e.mid[2] - H3) < 1e-6 && e.curves?.some((c) => /\|tx-t1-\d+-/.test(c) && keep(Number(/\|tx-t1-(\d+)-/.exec(c)![1]))))
        .map((e) => ({ body: b.id, mid: e.mid, dir: e.dir, length: e.length, curves: e.curves, steps: e.steps })),
    );
  const bevelled = async (words: string, keep?: (l: number) => boolean) => {
    const es = made(item(words));
    const fs = build(es, words);
    const plain = await after(fs, "E");
    const C = { id: "C", name: "C", type: "chamfer", radius: D, edges: tops(plain.r, keep) } as unknown as Feature;
    const done = await after([...fs, C], "E");
    return { es, fs: [...fs, C], plain: volume(plain.body), done: volume(done.body), r: done.r, edges: (C as unknown as { edges: unknown[] }).edges.length };
  };
  const ab = await bevelled("AB");
  check("AB bevelled, every top edge", ab.r.errors.length === 0 && ab.edges === 24 && ab.done < ab.plain - 0.5, [ab.r.errors, ab.edges, ab.plain, ab.done]);
  const marked = (fs: Feature[]) => (fs[2] as unknown as { edges: { gone?: boolean; curves?: string[] }[] }).edges.filter((e) => e.gone);
  for (const [w, kept] of [["XB", [1]], ["ABC", [0, 1]], ["A", [0]]] as const) {
    const now = made(item(w));
    const fs = structuredClone(ab.fs);
    followText(fs, "s", ab.es, now, "t1");
    (fs[0] as { entities: SketchEntity[] }).entities = now;
    const got = await after(fs, "E");
    // The same words made afresh, the letters that stayed bevelled.
    const fresh = await bevelled(w, (l) => (kept as readonly number[]).includes(l));
    const gone = marked(fs);
    const same = got.errors.length === 0 && near(volume(got.body), fresh.done, fresh.done * 1e-6);
    if (w === "XB") {
      check("AB made XB: the B keeps its bevel, the X is not bevelled by guess", same && fresh.done < fresh.plain - 0.2, [volume(got.body), fresh.done, fresh.plain, got.errors]);
      check("AB made XB: a note says how many edges are gone", gone.length === 11 && (got.r.notes ?? []).some((n) => n.message.startsWith(`11 of the 24 edges`)), [gone.length, got.r.notes]);
    } else if (w === "ABC") check("AB made ABC: both letters keep their bevel, nothing gone", same && gone.length === 0, [volume(got.body), fresh.done, gone.length]);
    else check("AB made A: the A keeps its bevel, only the B's edges are gone", same && gone.length === 13 && gone.every((e) => e.curves!.some((c) => c.includes("|tx-t1-1-"))), [volume(got.body), fresh.done, gone.length]);
  }
  // The words moved and made bigger: the same letters, every edge kept.
  const big = made(item("AB", { size: 12, at: [5, 3] }));
  const fsB = structuredClone(ab.fs);
  followText(fsB, "s", ab.es, big, "t1");
  check("the words moved and made bigger: no edge marked gone", marked(fsB).length === 0);
}

done();
