// 2D design's commands run as on the command line: each answer typed or picked in turn (scripted here).
import { setDegreeSource } from "../src/units";
import { COMMANDS, Cancel, findCommand, parsePoint, suggest, type Ask, type Ctx } from "../src/draft2d/commands";
import { areaOf, pathLength, trimmedPart } from "../src/draft2d/ops";
import { draftToDXF, drawingBody, extents, hatchSegments } from "../src/draft2d/render";
import { emptyDraft, type Draft2D, type Ent2D, type V2 } from "../src/draft2d/types";
import { arcEndsAngle, arcEndsRadius, blendPoints, reorder, shownOrder } from "../src/draft2d/more";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  ok ? passed++ : failed++;
  console.log(ok ? "ok  " : "FAIL", name, typeof info === "string" ? info : JSON.stringify(info));
};
const near = (a: number, b: number, t = 1e-6) => Math.abs(a - b) <= t;

/** A command run with its answers given in order: points [x,y], words, numbers, objects ({pick: id, at}), null (Enter). */
async function run(d: Draft2D, cmd: string, answers: unknown[], pre: string[] = [], extra: Partial<Ctx> = {}): Promise<{ d: Draft2D; said: string[] }> {
  const said: string[] = [];
  let doc = structuredClone(d);
  let preIds = pre;
  const next = (what: string) => {
    if (!answers.length) throw new Error(`no answer left for: ${what}`);
    return answers.shift();
  };
  const ent = (id: string) => doc.ents.find((e) => e.id === id)!;
  const ask: Ask = {
    point: async (prompt) => next(prompt) as V2 | string | null,
    select: async (prompt) => {
      const v = next(prompt);
      if (v === null) return [];
      return (v as string[]).map(ent);
    },
    pick: async (prompt) => {
      const v = next(prompt) as { pick: string; at: V2 } | string | null;
      if (v === null || typeof v === "string") return v;
      return { e: ent(v.pick), at: v.at };
    },
    num: async (prompt) => next(prompt) as number | string | null,
    side: async (prompt) => next(prompt) as { p: V2; value: number } | string | null,
    text: async (prompt) => next(prompt) as string | null,
  };
  const mem: Record<string, unknown> = {};
  const c: Ctx = {
    ask,
    d: () => doc,
    commit: (fn) => {
      const n = structuredClone(doc);
      fn(n);
      doc = n;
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
    ...extra,
  };
  const def = findCommand(cmd)!;
  try {
    await def.run(c);
  } catch (e) {
    if (!(e instanceof Cancel)) throw e;
    said.push("*Cancel*");
  }
  if (answers.length) said.push(`(${answers.length} answers left over)`);
  return { d: doc, said };
}
const only = <T extends Ent2D["t"]>(d: Draft2D, t: T) => d.ents.filter((e) => e.t === t) as (Ent2D & { t: T })[];

// ---- Typed points
{
  check("x,y", JSON.stringify(parsePoint("10,20", null, null)) === "[10,20]");
  check("@dx,dy from the last point", JSON.stringify(parsePoint("@5,-5", [10, 10], null)) === "[15,5]");
  const p = parsePoint("@10<90", [0, 0], null)!;
  check("@d<angle", near(p[0], 0) && near(p[1], 10), p);
  const q = parsePoint("25", [0, 0], [3, 4])!;
  check("a lone distance along the pointer's way", near(q[0], 15) && near(q[1], 20), q);
  check("words aren't points", parsePoint("abc", [0, 0], null) === null);
  check("decimal comma with a semicolon", JSON.stringify(parsePoint("1,5;2,5", null, null)) === "[1.5,2.5]");
}

// ---- Command names
{
  check("aliases: L is LINE, TR is TRIM, O is OFFSET", findCommand("l")?.name === "LINE" && findCommand("TR")?.name === "TRIM" && findCommand("o")?.name === "OFFSET");
  check("an underscore before a name is fine", findCommand("_line")?.name === "LINE");
  check("suggestions for 'DIM'", suggest("DIM").some((c) => c.name === "DIMLINEAR"));
  const names = new Set<string>();
  let dup = "";
  for (const c of COMMANDS) for (const n of [c.name, ...c.aliases]) {
    if (names.has(n)) dup = n;
    names.add(n);
  }
  check("no name or alias used twice", !dup, dup);
  check("every command has a how-to", COMMANDS.every((c) => c.hint.length > 10));
}

const base = emptyDraft();

// ---- Draw
{
  const { d } = await run(base, "L", [[0, 0], [10, 0], [10, 10], "Close"]);
  check("LINE: three lines, closed back", only(d, "line").length === 3);
  const { d: d2 } = await run(base, "L", [[0, 0], [10, 0], [10, 10], "Undo", [0, 10], null]);
  check("LINE: Undo takes the last one back", only(d2, "line").length === 2 && only(d2, "line")[1].b[0] === 0);
  const { d: d3 } = await run(base, "PL", [[0, 0], [10, 0], "Arc", [10, 10], "Line", [0, 10], "Close"]);
  const pl = only(d3, "pline")[0];
  check("PLINE with an arc: closed, one bulge", !!pl && !!pl.closed && (pl.bulge?.filter((g) => g).length ?? 0) === 1, pl);
  check("…the arc tangent to the line before (a half circle)", !!pl && near(Math.abs(pl.bulge![1]), 1, 1e-9), pl?.bulge);
  // As a sketch's line: the first point clicked again closes the shape and ends it (no answers left over).
  const { d: dc, said: sc } = await run(base, "L", [[0, 0], [10, 0], [10, 10], [0, 0]]);
  check("LINE: the first point again closes it and ends", only(dc, "line").length === 3 && !sc.some((m) => m.includes("left over")), sc);
  const { d: dn } = await run(base, "L", [[0, 0], [10, 0], [0, 0], null]);
  check("LINE: back onto the first point after one line doesn't close (two lines)", only(dn, "line").length === 2);
  const { d: dp, said: sp } = await run(base, "PL", [[0, 0], [10, 0], [10, 10], [0, 0]]);
  const plc = only(dp, "pline")[0];
  check("PLINE: the first point again closes it", !!plc?.closed && plc.pts.length === 3 && !sp.some((m) => m.includes("left over")), plc);
  const { d: d4 } = await run(base, "C", [[5, 5], 3]);
  check("CIRCLE by centre and radius", only(d4, "circle")[0]?.r === 3);
  const { d: d5 } = await run(base, "C", [[5, 5], "Diameter", 8]);
  check("CIRCLE by diameter", only(d5, "circle")[0]?.r === 4);
  const { d: d6 } = await run(base, "C", ["3P", [10, 0], [0, 10], [-10, 0]]);
  check("CIRCLE through 3 points", near(only(d6, "circle")[0]?.r, 10));
  const { d: d7 } = await run(base, "A", [[10, 0], [0, 10], [-10, 0]]);
  check("ARC through 3 points: half a circle", near(pathLength(only(d7, "arc")[0]), Math.PI * 10));
  const { d: d8 } = await run(base, "REC", [[0, 0], [20, 10]]);
  check("RECTANG: 20 × 10", near(areaOf(only(d8, "pline")[0])!.area, 200));
  const { d: d9 } = await run(base, "REC", ["Fillet", 2, [0, 0], [20, 10]]);
  check("RECTANG with rounded corners", near(areaOf(only(d9, "pline")[0])!.area, 200 - (4 - Math.PI) * 4, 1e-6));
  const { d: d10 } = await run(base, "POL", [6, [0, 0], [10, 0]]);
  check("POLYGON: a hexagon", only(d10, "pline")[0]?.pts.length === 6);
  const { d: d11 } = await run(base, "EL", [[0, 0], [10, 0], 5]);
  check("ELLIPSE", only(d11, "ellipse")[0]?.rx === 10 && only(d11, "ellipse")[0]?.ry === 5);
  const { d: d12 } = await run(base, "SPL", [[0, 0], [5, 5], [10, 0], null]);
  check("SPLINE through 3 points", only(d12, "spline")[0]?.pts.length === 3);
  const { d: d13 } = await run(base, "XL", ["Horizontal", [0, 5], null]);
  check("XLINE level", only(d13, "xline")[0]?.d[1] === 0);
  const { d: d14 } = await run(base, "SLOT", [[0, 0], [20, 0], 6]);
  check("SLOT 20 apart, 6 wide", near(areaOf(only(d14, "pline")[0])!.area, 20 * 6 + Math.PI * 9, 1e-6));
  const { d: d15 } = await run(base, "TEXT", ["Height", 5, [0, 0], "Hello", "World", null]);
  const ts = only(d15, "text");
  check("TEXT: two lines, 5 high, one under the other", ts.length === 2 && ts[0].h === 5 && ts[1].p[1] < ts[0].p[1], ts);
  check("…and the height kept for the next text", d15.textHeight === 5);
  // No height and angle asked by default: a point, then the words, at the drawing's height and level.
  const { d: d15b } = await run(base, "TEXT", [[0, 0], "Level", null]);
  check("TEXT: straight to the words, level, at the drawing's height", only(d15b, "text")[0]?.text === "Level" && !only(d15b, "text")[0]?.rot && only(d15b, "text")[0]?.h === base.textHeight);
  const { d: d16 } = await run(base, "MT", [[0, 0], [50, -20], "A paragraph of text that wraps"]);
  check("MTEXT: wraps at the box's width", only(d16, "text")[0]?.width === 50);
  const { d: d17 } = await run(base, "LE", [[0, 0], [10, 10], null, "Note"]);
  check("LEADER with its text", only(d17, "leader")[0]?.text === "Note");
  const { d: d18 } = await run(base, "TABLE", [3, 4, [0, 0]]);
  check("TABLE 3 × 4", only(d18, "table")[0]?.cells.length === 4 && only(d18, "table")[0]?.cells[0].length === 3);
}

// ---- Dimensions
{
  const { d } = await run(base, "DLI", [[0, 0], [30, 10], [15, 20]]);
  const dim = only(d, "dim")[0];
  check("DIMLINEAR placed above: measures across (30)", dim?.dir === "h", dim);
  const { d: d2 } = await run(base, "DAL", [[0, 0], [30, 40], [0, 50]]);
  check("DIMALIGNED", only(d2, "dim")[0]?.kind === "aligned");
  const withLine: Draft2D = { ...base, ents: [{ id: "a", layer: "0", t: "line", a: [0, 0], b: [10, 0] }, { id: "b", layer: "0", t: "line", a: [0, 0], b: [0, 10] }, { id: "c", layer: "0", t: "circle", c: [50, 50], r: 5 }] };
  const { d: d3 } = await run(withLine, "DAN", [{ pick: "a", at: [8, 0] }, { pick: "b", at: [0, 8] }, [5, 5]]);
  check("DIMANGULAR between two lines", only(d3, "dim")[0]?.kind === "angular");
  const { d: d4 } = await run(withLine, "DDI", [{ pick: "c", at: [55, 50] }, [60, 60]]);
  check("DIMDIAMETER on a circle", only(d4, "dim")[0]?.kind === "diameter");
  const { d: d5 } = await run(base, "DLI", [[0, 0], [10, 0], [5, 5]]);
  const { d: d6 } = await run(d5, "DCO", [{ pick: only(d5, "dim")[0].id, at: [5, 5] }, [20, 0], [35, 0], null]);
  check("DIMCONTINUE: two more in the chain", only(d6, "dim").length === 3 && only(d6, "dim")[2].a[0] === 20);
}

// ---- Modify
{
  const sq: Draft2D = { ...base, ents: [{ id: "h", layer: "0", t: "line", a: [0, 0], b: [20, 0] }, { id: "v1", layer: "0", t: "line", a: [5, -5], b: [5, 5] }, { id: "v2", layer: "0", t: "line", a: [15, -5], b: [15, 5] }] };
  const { d } = await run(sq, "TR", [{ pick: "h", at: [10, 0] }, null]);
  check("TRIM (every object an edge): the middle gone", only(d, "line").length === 4, only(d, "line").length);
  const { d: d2 } = await run({ ...base, ents: [{ id: "s", layer: "0", t: "line", a: [0, 0], b: [3, 0] }, { id: "w", layer: "0", t: "line", a: [10, -5], b: [10, 5] }] }, "EX", [{ pick: "s", at: [2.5, 0] }, null]);
  check("EXTEND to the wall", only(d2, "line").some((l) => l.b[0] === 10));
  const { d: d3 } = await run(sq, "O", [["h"], { p: [10, 5], value: 2 }, null]);
  check("OFFSET 2 up", only(d3, "line").some((l) => near(l.a[1], 2) && near(l.b[1], 2)));
  const { d: d4 } = await run(sq, "M", [[0, 0], [100, 0]], ["h"]);
  check("MOVE the picked line 100 across", only(d4, "line").find((l) => l.id === "h")!.a[0] === 100);
  const { d: d5 } = await run(sq, "CO", [[0, 0], [0, 10], [0, 20], null], ["h"]);
  check("COPY twice", only(d5, "line").length === 5);
  const { d: d6 } = await run(sq, "RO", [[0, 0], Math.PI / 2], ["h"]);
  const r = only(d6, "line").find((l) => l.id === "h")!;
  check("ROTATE 90° about the origin", near(r.b[0], 0) && near(r.b[1], 20), r);
  const { d: d7 } = await run(sq, "SC", [[0, 0], 2], ["h"]);
  check("SCALE ×2", only(d7, "line").find((l) => l.id === "h")!.b[0] === 40);
  const { d: d8 } = await run(sq, "MI", [[0, 0], [0, 10]], ["v1"]);
  check("MIRROR keeps the original, adds its image", only(d8, "line").length === 4 && only(d8, "line").some((l) => near(l.a[0], -5)));
  const corner: Draft2D = { ...base, ents: [{ id: "a", layer: "0", t: "line", a: [0, 0], b: [10, 0] }, { id: "b", layer: "0", t: "line", a: [12, 2], b: [12, 10] }] };
  const { d: d9 } = await run(corner, "F", ["Radius", 2, { pick: "a", at: [5, 0] }, { pick: "b", at: [12, 8] }]);
  check("FILLET r 2: an arc added", only(d9, "arc").length === 1 && near(only(d9, "arc")[0].r, 2));
  const { d: d10 } = await run(corner, "CHA", ["Distance", 1, 1, { pick: "a", at: [5, 0] }, { pick: "b", at: [12, 8] }]);
  check("CHAMFER 1 × 1: a line added", only(d10, "line").length === 3);
  const { d: d11 } = await run(sq, "AR", ["Rectangular", 2, 3, 10, 30], ["v1"]);
  check("ARRAY 2 × 3: 5 copies", only(d11, "line").length === 3 + 5);
  const { d: d12 } = await run(sq, "AR", ["Polar", [0, 0], 4, 360, null], ["v1"]);
  check("ARRAY polar 4: 3 copies", only(d12, "line").length === 3 + 3);
  const box: Draft2D = { ...base, ents: [{ id: "r", layer: "0", t: "pline", pts: [[0, 0], [10, 0], [10, 10], [0, 10]], closed: true }] };
  const { d: d13 } = await run(box, "X", [], ["r"]);
  check("EXPLODE a rectangle: 4 lines", only(d13, "line").length === 4 && !only(d13, "pline").length);
  const { d: d14 } = await run(d13, "J", [], only(d13, "line").map((l) => l.id));
  check("JOIN them back: one closed polyline", only(d14, "pline").length === 1 && !!only(d14, "pline")[0].closed);
  const { d: d15 } = await run(sq, "BR", [{ pick: "h", at: [8, 0] }, [12, 0]]);
  check("BREAK a gap 8-12 out of the line", only(d15, "line").length === 4);
  const { d: d16 } = await run(box, "S", [[8, -1], [12, 11], [0, 0], [5, 0]]);
  check("STRETCH the right side 5 on", near(areaOf(only(d16, "pline")[0])!.area, 150));
  const { d: d17 } = await run(sq, "LEN", ["DElta", 5, { pick: "h", at: [19, 0] }, null]);
  check("LENGTHEN by 5", only(d17, "line").find((l) => l.id === "h")!.b[0] === 25);
  const { d: d18 } = await run(sq, "E", [], ["v1", "v2"]);
  check("ERASE two", only(d18, "line").length === 1);
  const dup: Draft2D = { ...base, ents: [...sq.ents, { id: "h2", layer: "0", t: "line", a: [20, 0], b: [0, 0] }] };
  const { d: d19 } = await run(dup, "OK", [null]);
  check("OVERKILL: the line drawn twice (backwards) deleted", only(d19, "line").length === 3);
  const { d: d20 } = await run(sq, "DIV", [{ pick: "h", at: [1, 0] }, 4]);
  check("DIVIDE in 4: 3 points", only(d20, "point").length === 3);
  const { d: d21 } = await run({ ...sq, layers: [...sq.layers, { ...sq.layers[0], name: "Walls", color: "#ff0000" }], ents: [...sq.ents, { id: "w", layer: "Walls", t: "line", a: [0, 9], b: [1, 9], color: "#00ff00" }] }, "MA", [{ pick: "w", at: [0, 9] }, { pick: "h", at: [5, 0] }, null]);
  const mh = only(d21, "line").find((l) => l.id === "h")!;
  check("MATCHPROP: the layer and colour copied", mh.layer === "Walls" && mh.color === "#00ff00");
}

// ---- Hatch, blocks, layers
{
  const box: Draft2D = { ...base, ents: [{ id: "r", layer: "0", t: "pline", pts: [[0, 0], [10, 0], [10, 10], [0, 10]], closed: true }, { id: "c", layer: "0", t: "circle", c: [5, 5], r: 2 }] };
  const { d, said } = await run(box, "H", [[1, 1], null]);
  const h = only(d, "hatch")[0];
  check("HATCH by a point inside: an outline and the island", !!h && h.loops.length === 2, said);
  check("…its area the square's less the circle's", !!h && near(areaOf(h)!.area, 100 - Math.PI * 4, 0.1), h && areaOf(h));
  check("hatch lines inside only", hatchSegments(h.loops, "ansi31", 1, 0).every(([a, b]) => [a, b].every((p) => p[0] >= -1e-6 && p[0] <= 10 + 1e-6)));
  const { said: s2 } = await run(base, "H", [[1, 1], null]);
  check("HATCH where nothing is closed: said so", s2.some((s) => s.includes("No closed area")));
  const { d: d2 } = await run(box, "B", [[5, 5], "Bolt"], ["c"]);
  check("BLOCK: the circle made a block, put in where it was", !!d2.blocks.Bolt && only(d2, "insert").length === 1 && !only(d2, "circle").length);
  // The block window: its name, and the objects kept as they were, or deleted.
  let asked: { name: string; ents: number; base: V2 } | null = null;
  const form = (after: "block" | "keep" | "delete"): Partial<Ctx> => ({
    blockForm: async (o) => ((asked = { name: o.name, ents: o.ents.length, base: o.base }), { name: "Nut", after }),
  });
  const { d: k1 } = await run(box, "B", [[1, 2]], ["c", "r"], form("keep"));
  check("BLOCK window: asked with a free name, the objects and the base point", !!asked && asked!.name === "Block1" && asked!.ents === 2 && asked!.base[0] === 1, asked);
  check("…keep: the objects stay, no copy put in", !!k1.blocks.Nut && k1.ents.length === 2 && !only(k1, "insert").length);
  const { d: k2 } = await run(box, "B", [[1, 2]], ["c"], form("delete"));
  check("…delete: the circle gone, nothing put in", !!k2.blocks.Nut && !only(k2, "circle").length && !only(k2, "insert").length);
  const { d: k3, said: ks } = await run(box, "B", [[1, 2]], ["c"], { blockForm: async () => null });
  check("…cancelled: nothing changed", !Object.keys(k3.blocks).length && only(k3, "circle").length === 1 && ks.includes("*Cancel*"));
  const { d: k4 } = await run(d2, "I", [[30, 30], null], [], { pickBlock: async (names) => names[0] });
  check("INSERT: the block picked in its window, then put in", only(k4, "insert").length === 2 && only(k4, "insert")[1].block === "Bolt");
  const { d: d3 } = await run(d2, "I", ["Bolt", "Scale", 2, [20, 20], null]);
  check("INSERT it again at twice the size", only(d3, "insert").length === 2 && only(d3, "insert")[1].sx === 2);
  const lay: Draft2D = { ...base, ents: [{ id: "a", layer: "Hidden", t: "line", a: [0, 0], b: [1, 0] }, { id: "b", layer: "Text", t: "line", a: [0, 1], b: [1, 1] }] };
  const { d: d4 } = await run(lay, "LAYISO", [], ["a"]);
  check("LAYISO: only that layer on", d4.layers.filter((l) => l.on).map((l) => l.name).join() === "Hidden");
  const { d: d5 } = await run(lay, "LAYMCUR", [{ pick: "b", at: [0, 1] }]);
  check("LAYMCUR: Text current", d5.current === "Text");
  const { d: d6 } = await run(lay, "LAYMCH", [{ pick: "b", at: [0, 1] }], ["a"]);
  check("LAYMCH: moved to Text", d6.ents.find((e) => e.id === "a")!.layer === "Text");
  const locked: Draft2D = { ...lay, layers: lay.layers.map((l) => (l.name === "Hidden" ? { ...l, locked: true } : l)) };
  const { d: d7 } = await run(locked, "E", [], ["a", "b"]);
  check("ERASE leaves objects on a locked layer", d7.ents.some((e) => e.id === "a") && !d7.ents.some((e) => e.id === "b"));
  const { said: s3 } = await run(base, "DI", [[0, 0], [3, 4]]);
  check("DIST says 5", s3.some((s) => s.startsWith("Distance = 5,")), s3);
  const { said: s4 } = await run(box, "AREA", ["Object", { pick: "r", at: [0, 5] }]);
  check("AREA of an object: 100", s4.some((s) => s.startsWith("Area = 100,")), s4);
  const txt: Draft2D = { ...base, ents: [{ id: "t", layer: "0", t: "text", p: [0, 0], text: "Steel plate", h: 3 }] };
  const { d: d8 } = await run(txt, "FIND", ["Steel", "Alu"]);
  check("FIND and replace", (d8.ents[0] as any).text === "Alu plate");
}

// ---- Drawn and saved
{
  const d: Draft2D = { ...base, ents: [{ id: "a", layer: "Hidden", t: "line", a: [0, 0], b: [100, 50] }, { id: "t", layer: "Text", t: "text", p: [0, 0], text: "A&B", h: 3 }, { id: "c", layer: "Construction", t: "circle", c: [0, 0], r: 200 }] };
  const ex = extents(d)!;
  check("extents: everything shown", ex[1][0] === 200);
  check("extents for printing: a layer not printed left out", extents(d, true)![1][0] === 100, extents(d, true));
  const body = drawingBody(d, { paper: true, style: "mono", lineweights: true, lwScale: 1 });
  check("on paper in mono: black", body.includes('stroke="#000000"') && !body.includes("#00c8ff"));
  check("the Hidden layer dashed", /stroke-dasharray/.test(body));
  check("text escaped", body.includes("A&amp;B"));
  const off = drawingBody({ ...d, layers: d.layers.map((l) => (l.name === "Hidden" ? { ...l, on: false } : l)) }, { paper: false, style: "color", lineweights: false, lwScale: null });
  check("a layer turned off isn't drawn", !off.includes('data-id="a"'));
  const dxf = draftToDXF(d);
  check("DXF: its layers in the table", /\n  2\nHidden\n/.test(dxf) && /\nLAYER\n/.test(dxf));
  check("DXF: the line on its layer", /LINE\n  8\nHidden/.test(dxf));
  check("DXF: ends with EOF", dxf.trimEnd().endsWith("EOF"));
}

// ---- The tools taken from the 3D sketch
{
  const { d } = await run(base, "RECTCEN", [[10, 10], [14, 13]]);
  const r = only(d, "pline")[0];
  const xs = r.pts.map((p) => p[0]);
  const ys = r.pts.map((p) => p[1]);
  check("RECTCEN: 8 x 6 round the centre", near(Math.min(...xs), 6) && near(Math.max(...xs), 14) && near(Math.min(...ys), 7) && near(Math.max(...ys), 13), r.pts);
  const { d: d2 } = await run(base, "RECT3P", [[0, 0], [10, 10], [0, 20]]);
  const r3 = only(d2, "pline")[0];
  check("RECT3P: a side at 45°, as high as the third point is from it", r3.pts.length === 4 && near(r3.pts[2][0], 0) && near(r3.pts[2][1], 20) && near(r3.pts[3][0], -10) && near(r3.pts[3][1], 10), r3.pts);
  const { d: d3 } = await run(base, "CIRCLE2P", [[0, 0], [10, 0]]);
  check("CIRCLE2P: Ø10 between the points", near(only(d3, "circle")[0].r, 5) && near(only(d3, "circle")[0].c[0], 5));
  const { d: d4 } = await run(base, "CIRCLE3P", [[10, 0], [0, 10], [-10, 0]]);
  check("CIRCLE3P: through three points: r 10 at 0,0", near(only(d4, "circle")[0].r, 10) && near(only(d4, "circle")[0].c[1], 0));
  const two: Draft2D = { ...base, ents: [{ id: "h", layer: "0", t: "line", a: [0, 0], b: [100, 0] }, { id: "v", layer: "0", t: "line", a: [0, 0], b: [0, 100] }] };
  const { d: d5 } = await run(two, "TTR", [{ pick: "h", at: [20, 0] }, { pick: "v", at: [0, 20] }, 5]);
  const tc = only(d5, "circle")[0];
  check("CIRCLETTR: r 5 in the corner of two lines, touching both", !!tc && near(tc.c[0], 5) && near(tc.c[1], 5), tc);
  const circ: Draft2D = { ...base, ents: [{ id: "c", layer: "0", t: "circle", c: [0, 0], r: 10 }, { id: "l", layer: "0", t: "line", a: [-50, 30], b: [50, 30] }] };
  const { d: d5b } = await run(circ, "CIRCLETTR", [{ pick: "c", at: [0, 10] }, { pick: "l", at: [0, 30] }, 10]);
  const tb = only(d5b, "circle").find((x) => x.id !== "c");
  check("CIRCLETTR: between a circle and a line above it, r 10 fits exactly", !!tb && near(tb.c[0], 0, 1e-6) && near(tb.c[1], 20, 1e-6), tb);
  const { d: d6 } = await run(base, "ARCCEN", [[0, 0], [10, 0], [0, 10]]);
  const ac = only(d6, "arc")[0];
  check("ARCCEN: a quarter, anticlockwise from the start", near(ac.r, 10) && near(ac.a0, 0) && near(ac.a1, Math.PI / 2), ac);
  const ln: Draft2D = { ...base, ents: [{ id: "a", layer: "0", t: "line", a: [0, 0], b: [10, 0] }] };
  const { d: d7 } = await run(ln, "ARCTAN", [{ pick: "a", at: [9, 0] }, [20, 10]]);
  const ta = only(d7, "arc")[0];
  check("ARCTAN: from the line's end, smoothly: centre straight above that end", !!ta && near(ta.c[0], 10) && near(ta.c[1], 10) && near(ta.r, 10), ta);
  const { d: d8 } = await run(base, "SLOTOVERALL", [[0, 0], [30, 0], 10]);
  const so = only(d8, "pline")[0];
  check("SLOTOVERALL: 30 end to end - its end centres at 5 and 25", near(so.pts[0][0], 5) && near(so.pts[2][0], 25), so.pts);
  const { d: d9 } = await run(base, "SLOTCEN", [[0, 0], [10, 0], 4]);
  const sc = only(d9, "pline")[0];
  check("SLOTCEN: centred: end centres at -10 and 10", near(sc.pts[0][0], -10) && near(sc.pts[2][0], 10), sc.pts);
  const { d: d10 } = await run(base, "ARCSLOT", [[0, 0], [20, 0], [0, 20], 4]);
  const as = only(d10, "pline")[0];
  check("ARCSLOT: closed, two arcs and two round ends", !!as?.closed && as.bulge!.length === 4 && near(as.bulge![1], 1) && near(as.pts[0][0], 22), as);
  check("…the slot's area: the band's quarter plus a round end", near(areaOf(as).area, (Math.PI / 4) * (22 * 22 - 18 * 18) + Math.PI * 4, 1e-6), areaOf(as));
  const { d: d11 } = await run(base, "SPIRAL", [[0, 0], 0, 5, 3]);
  const sp = only(d11, "spline")[0];
  const far = Math.max(...sp.pts.map((p) => Math.hypot(p[0], p[1])));
  check("SPIRAL: 3 turns 5 apart reach 15", near(far, 15, 1e-6), far);
  const { d: d12 } = await run(base, "EQUATION", ["10*cos(t)", "10*sin(t)", 0, 2 * Math.PI, [5, 5]]);
  const eq = only(d12, "spline")[0];
  check("EQUATION: a circle from formulas, closed, moved to 5,5", !!eq?.closed && eq.pts.every((p) => near(Math.hypot(p[0] - 5, p[1] - 5), 10, 1e-6)), eq?.pts.length);
  const { said } = await run(base, "EQUATION", ["t", "sin(", 0, 1]);
  check("EQUATION: a formula not understood is said", said.some((m) => m.startsWith("Not understood")), said);
  const { d: d13 } = await run(base, "CONIC", [[0, 0], [10, 10], [0, 10], 0.5]);
  const co = only(d13, "spline")[0];
  check("CONIC: from start to end", !!co && near(co.pts[0][0], 0) && near(co.pts[co.pts.length - 1][1], 10), co?.pts.length);
  const { d: d14 } = await run(base, "PTLIST", ["1,1\n2;3\n4\t5", "Polyline"]);
  check("PTLIST: three points as a polyline (commas, semicolons, tabs)", JSON.stringify(only(d14, "pline")[0]?.pts) === "[[1,1],[2,3],[4,5]]");
  const { d: d14b } = await run(base, "PTLIST", ["0,0\n5,5", "Points"]);
  check("PTLIST: as points", only(d14b, "point").length === 2);
  const circles: Draft2D = { ...base, ents: [{ id: "c1", layer: "0", t: "circle", c: [0, 0], r: 5 }, { id: "c2", layer: "0", t: "circle", c: [30, 0], r: 5 }] };
  const { d: d15 } = await run(circles, "TANLINE", [{ pick: "c1", at: [0, 5] }, { pick: "c2", at: [30, 5] }]);
  const tl = only(d15, "line")[0];
  check("TANLINE: over the top of two equal circles", !!tl && near(tl.a[1], 5) && near(tl.b[1], 5) && near(tl.a[0], 0) && near(tl.b[0], 30), tl);
  const { d: d15b } = await run(circles, "TANLINE", [{ pick: "c1", at: [1, 5] }, { pick: "c2", at: [29, -5] }]);
  const tx = only(d15b, "line")[0];
  check("TANLINE: crossing between them when picked top and bottom", !!tx && tx.a[1] > 0 && tx.b[1] < 0, tx);
  const gaps: Draft2D = { ...base, ents: [{ id: "g1", layer: "0", t: "line", a: [0, 0], b: [10, 0] }, { id: "g2", layer: "0", t: "line", a: [10.2, 0], b: [20, 0] }, { id: "g3", layer: "0", t: "line", a: [25, 0], b: [30, 0] }] };
  const { d: d16, said: s16 } = await run(gaps, "CLOSEGAPS", [["g1", "g2", "g3"], 0.5]);
  const [g1, g2] = ["g1", "g2"].map((id) => d16.ents.find((e) => e.id === id) as Ent2D & { t: "line" });
  check("CLOSEGAPS: the 0.2 gap met halfway, the 5 gap left", near(g1.b[0], 10.1) && near(g2.a[0], 10.1) && s16.includes("1 gaps closed"), s16);
  const { d: d17 } = await run(ln, "OFFSETBOTH", [["a"], { p: [4, 5], value: 3 }, []]);
  const ys2 = only(d17, "line").map((l) => l.a[1]).sort((a, b) => a - b);
  check("OFFSETBOTH: a copy 3 each side", JSON.stringify(ys2) === "[-3,0,3]", ys2);
  const { d: d18 } = await run(circles, "CENTERMARK", [["c1", "c2"]]);
  check("CENTERMARK: two centre lines a circle, in the centre linetype", only(d18, "line").length === 4 && only(d18, "line").every((l) => l.linetype === "center"));
  const par: Draft2D = { ...base, ents: [{ id: "p1", layer: "0", t: "line", a: [0, 0], b: [20, 0] }, { id: "p2", layer: "0", t: "line", a: [20, 10], b: [0, 10] }] };
  const { d: d19 } = await run(par, "CENTERLINE", [{ pick: "p1", at: [5, 0] }, { pick: "p2", at: [5, 10] }]);
  const cl = only(d19, "line").find((l) => l.linetype === "center")!;
  check("CENTERLINE: halfway between, along them (one drawn the other way)", !!cl && near(cl.a[1], 5) && near(cl.b[1], 5) && cl.a[0] < 0 && cl.b[0] > 20, cl);
}

// ---- Arcs by their ends, a blend curve, the drawing order
{
  const L = { layer: "0" };
  const onIt = (a: Ent2D & { t: "arc" }, p: V2) => near(Math.hypot(p[0] - a.c[0], p[1] - a.c[1]), a.r, 1e-9);
  const r1 = arcEndsRadius([0, 0], [10, 0], 5, L) as Ent2D & { t: "arc" };
  check("arc by two ends and a radius of half their distance: a half circle, centre between them", !!r1 && near(r1.r, 5) && near(r1.c[0], 5) && near(r1.c[1], 0), r1);
  const r2 = arcEndsRadius([0, 0], [10, 0], 8, L) as Ent2D & { t: "arc" };
  const r3 = arcEndsRadius([0, 0], [10, 0], -8, L) as Ent2D & { t: "arc" };
  check("arc by radius: both ends on it; a minus radius puts the centre on the other side", onIt(r2, [0, 0]) && onIt(r2, [10, 0]) && r2.c[1] > 0 && r3.c[1] < 0, [r2, r3]);
  check("arc by radius too small for its ends: none", arcEndsRadius([0, 0], [10, 0], 4, L) === null);
  const g = arcEndsAngle([0, 0], [10, 0], Math.PI / 2, L) as Ent2D & { t: "arc" };
  check("arc by an angle of 90°: radius half the chord over sin 45°", near(g.r, 5 / Math.sin(Math.PI / 4)) && onIt(g, [0, 0]) && onIt(g, [10, 0]), g);
  check("arc by an angle of 0 or 360: none", arcEndsAngle([0, 0], [10, 0], 0, L) === null && arcEndsAngle([0, 0], [10, 0], 2 * Math.PI, L) === null);
  const { d: da } = await run(base, "ASER", [[0, 0], [10, 0], 5]);
  check("ARCSER draws the arc", only(da, "arc").length === 1 && near(only(da, "arc")[0].r, 5));
  const { said: sa } = await run(base, "ASER", [[0, 0], [10, 0], 2]);
  check("ARCSER with too small a radius says so", sa.some((m) => /less than half/.test(m)), sa);
  const { d: db } = await run(base, "ASEA", [[0, 0], [0, 10], 180]);
  check("ARCSEA 180°: a half circle", near(only(db, "arc")[0]?.r ?? 0, 5), only(db, "arc"));
  const bp = blendPoints([0, 0], [1, 0], [10, 10], [0, -1]);
  check("blend: from the first end to the second", near(bp[0][0], 0) && near(bp[bp.length - 1][1], 10));
  check("blend: leaves the first end along its way (x grows first, y little)", bp[1][0] > 0 && bp[1][1] < bp[1][0]);
  const lines: Draft2D = { ...base, ents: [
    { id: "l1", layer: "0", t: "line", a: [-10, 0], b: [0, 0] },
    { id: "l2", layer: "0", t: "line", a: [10, 10], b: [10, 20] },
  ] };
  const { d: dbl } = await run(lines, "BLE", [{ pick: "l1", at: [-1, 0] }, { pick: "l2", at: [10, 11] }]);
  const sp = only(dbl, "spline")[0];
  check("BLEND joins the two free ends with a curve", !!sp && near(sp.pts[0][0], 0) && near(sp.pts[sp.pts.length - 1][1], 10), sp);
  const ids = (es: Ent2D[]) => es.map((e) => e.id).join("");
  const es = ["a", "b", "c", "d"].map((id) => ({ id, layer: "0", t: "line", a: [0, 0], b: [1, 1] }) as Ent2D);
  check("reorder: to the front", ids(reorder(es, new Set(["a"]), "front")) === "bcda");
  check("reorder: to the back", ids(reorder(es, new Set(["d"]), "back")) === "dabc");
  check("reorder: above another", ids(reorder(es, new Set(["a"]), "above", new Set(["c"]))) === "bcad");
  check("reorder: under another", ids(reorder(es, new Set(["d"]), "under", new Set(["b"]))) === "adbc");
  const h: Ent2D[] = [es[0], { id: "h", layer: "0", t: "hatch", loops: [], pattern: "solid" } as unknown as Ent2D];
  check("the order as shown: hatches first", ids(shownOrder(h)) === "ha");
  const four: Draft2D = { ...base, ents: es };
  const { d: dor } = await run(four, "DR", [["a"], "Under", ["c"]]);
  check("DRAWORDER Under: drawn just under the other, and the order kept as set", ids(dor.ents) === "bacd" && dor.ordered === true, ids(dor.ents));
  const { d: dtf } = await run({ ...base, ents: [{ id: "t", layer: "0", t: "text", at: [0, 0], text: "x", h: 2 } as unknown as Ent2D, ...es] }, "TEXTTOFRONT", []);
  check("TEXTTOFRONT: the text drawn last", dtf.ents[dtf.ents.length - 1].id === "t", ids(dtf.ents));
}

// ---- Measuring (list items 13, 14, 20)
{
  const w: Draft2D = { ...base, ents: [{ id: "a", layer: "0", t: "line", a: [0, 0], b: [30, 40] }, { id: "b", layer: "0", t: "line", a: [0, 0], b: [10, 0] }, { id: "c", layer: "0", t: "circle", c: [50, 50], r: 5 }] };
  const { d } = await run(w, "DIMLINEAR", ["#a@15,20", [40, 20]]);
  const dm = only(d, "dim")[0];
  check("DIMLINEAR: a click on a line takes the line (no length asked)", !!dm && dm.a[0] === 0 && dm.b[0] === 30, dm);
  const q = await run(w, "QMEASURE", [[15, 20], [55, 50], null], [], { pxSize: () => 1 });
  check("QMEASURE: the line under the pointer measured", q.said[0].startsWith("Length = 50"), q.said);
  check("QMEASURE: a circle's radius and diameter", q.said[1].includes("Diameter = 10"), q.said);
  const r = await run(w, "MEASURERADIUS", [{ pick: "c", at: [55, 50] }]);
  check("MEASURERADIUS", r.said[0].startsWith("Radius = 5"), r.said);
  const an = await run(w, "MEASUREANGLE", [{ pick: "a", at: [30, 40] }, { pick: "b", at: [10, 0] }]);
  check("MEASUREANGLE: two lines", an.said[0].startsWith("Angle = 53.13"), an.said);
  const an3 = await run(w, "MEASUREANGLE", [null, [10, 0], [0, 0], [0, 10]]);
  check("MEASUREANGLE: three points", an3.said[0].startsWith("Angle = 90°"), an3.said);
  setDegreeSource(() => "fractional");
  const an4 = await run(w, "MEASUREANGLE", [{ pick: "a", at: [30, 40] }, { pick: "b", at: [10, 0] }]);
  check("MEASUREANGLE in degrees and minutes", an4.said[0].startsWith("Angle = 53° 7′"), an4.said);
  setDegreeSource(() => "decimal");
  const ln = await run(w, "MEASURELENGTH", [["a", "b"]]);
  check("MEASURELENGTH: added up", ln.said[0].startsWith("Total length = 60"), ln.said);
}

{
  const a: Ent2D = { id: "a", layer: "0", t: "line", a: [0, 0], b: [10, 0] };
  const cut: Ent2D = { id: "k", layer: "0", t: "line", a: [4, -5], b: [4, 5] };
  const p = trimmedPart(a, [cut], [8, 0]) as Ent2D & { t: "line" };
  check("TRIM preview: exactly the part cut away", !!p && p.t === "line" && Math.min(p.a[0], p.b[0]) === 4 && Math.max(p.a[0], p.b[0]) === 10, p);
  check("TRIM preview: nothing crossing, nothing lit", trimmedPart(a, [], [8, 0]) === null);
}

// ---- Groups and leader arrows (list item 22)
{
  const w: Draft2D = { ...base, ents: [{ id: "a", layer: "0", t: "line", a: [0, 0], b: [10, 0] }, { id: "b", layer: "0", t: "line", a: [0, 0], b: [0, 10] }, { id: "L", layer: "0", t: "leader", pts: [[0, 0], [10, 10], [15, 10]], text: "x" }] };
  const g = await run(w, "GROUP", [["a", "b"], "Uchwyt"]);
  const gid = g.d.ents[0].group;
  check("GROUP: both objects carry the group", !!gid && g.d.ents[1].group === gid && g.d.groups?.[gid!]?.name === "Uchwyt", g.d.groups);
  const u = await run(g.d, "UNGROUP", [["a"]]);
  check("UNGROUP: the group gone from both", !u.d.ents[0].group && !u.d.ents[1].group && !Object.keys(u.d.groups ?? {}).length);
  const ge = await run(g.d, "GROUPEDIT", [{ pick: "a", at: [5, 0] }, "Selectable", null]);
  check("GROUPEDIT Selectable: off", ge.d.groups?.[gid!]?.selectable === false);
  const la = await run(w, "LEADERADD", [{ pick: "L", at: [5, 5] }, [20, 0], [30, 0], null]);
  const L = only(la.d, "leader")[0];
  check("LEADERADD: two more arrows", L.more?.length === 2, L.more);
  const lr = await run(la.d, "LEADERREMOVE", [{ pick: "L", at: [5, 5] }, [21, 0], null]);
  check("LEADERREMOVE: the nearest arrow taken off", only(lr.d, "leader")[0].more?.length === 1 && only(lr.d, "leader")[0].more![0][0][0] === 30);
  const c = await run(w, "CONSTRUCTION", [["a"]]);
  check("CONSTRUCTION: a line turned into a construction line", c.d.ents[0].layer === "Construction");
  const c2 = await run(c.d, "CONSTRUCTION", [["a"]]);
  check("CONSTRUCTION again: back", c2.d.ents[0].layer === "0");
}

// ---- Revision cloud options (list item 11)
{
  const w: Draft2D = { ...base, ents: [{ id: "c", layer: "0", t: "circle", c: [0, 0], r: 20 }] };
  const a = await run(w, "REVCLOUD", ["Circle", [0, 0], [10, 0]]);
  check("REVCLOUD Circle: a round cloud", only(a.d, "cloud").length === 1 && only(a.d, "cloud")[0].pts.length >= 8);
  const b = await run(w, "REVCLOUD", ["Object", { pick: "c", at: [20, 0] }, "No"]);
  check("REVCLOUD Object: round the circle, the circle gone", only(b.d, "cloud").length === 1 && only(b.d, "circle").length === 0);
  const r = await run(w, "REVCLOUD", ["Inverted", [0, 0], [10, 10]]);
  check("REVCLOUD Inverted: arcs turned in", only(r.d, "cloud")[0]?.inv === true);
}

// ---- The command line's list: what fits the words typed, the best first.
{
  const names = (w: string, o?: Parameters<typeof suggest>[2], n = 8) => suggest(w, n, o).map((c) => c.name);
  check("TR: TRIM, whose short name it is, comes first", names("tr")[0] === "TRIM", names("tr"));
  check("L: LINE first (its short name), then those that begin with L", names("l")[0] === "LINE" && names("l").slice(1, 4).every((x) => { const c = findCommand(x)!; return c.name.startsWith("L") || c.aliases.some((a) => a.startsWith("L")); }), names("l"));
  check("CIR: CIRCLE, then its kinds", names("cir")[0] === "CIRCLE" && names("cir")[1] === "CIRCLE2P", names("cir"));
  check("what Enter would run is the first: C is CIRCLE, not COPY", names("c")[0] === findCommand("c")!.name);
  const rank = names("tr", undefined, 200);
  check("those that begin with the word come before those that only hold it", rank.indexOf("TRIM") < rank.indexOf("STRETCH") && rank.includes("STRETCH"), rank.slice(0, 6));
  check("no more than asked for", names("e", undefined, 5).length === 5 && names("e", undefined, 3).length === 3);
  check("nothing typed: no list", names("").length === 0 && names("   ").length === 0);
  check("a leading underscore is not part of the name", names("_line")[0] === "LINE");
  check("no command fits: an empty list", names("qqqq").length === 0);
  const plain = names("ci");
  const lately = names("ci", { recent: ["CIRCLE3P", "MOVE", "CIRCLE2P"] });
  check("of those that fit alike, the one used lately comes first", plain[0] === "CIRCLE" && lately[0] === "CIRCLE3P" && lately[1] === "CIRCLE2P" && lately[2] === "CIRCLE", { plain, lately });
  check("a better fit still comes before one used lately", names("tr", { recent: ["STRETCH"] })[0] === "TRIM");
  const pl = (c: { name: string; label: string }) => (c.name === "TRIM" ? "Przytnij" : c.name === "MOVE" ? "Przesuń" : c.label);
  const inPolish = names("prz", { label: pl });
  check("a command is found by its name in the app's language too", inPolish.includes("TRIM") && inPolish.includes("MOVE"), inPolish);
  check("its own name and short names still come before the name in the app's language", names("m", { label: () => "Mmm" })[0] === "MOVE");
}

// ---- ZOOMFACTOR: the zoom per notch of the wheel from the command line - the setting the slider in Settings moves.
{
  let kept = 50;
  const asked: string[] = [];
  const setting: Ctx["setting"] = (_k, v) => (v !== undefined ? (kept = v) : kept);
  const go = async (answers: unknown[]) => {
    const said: string[] = [];
    const left = [...answers];
    const c = {
      ask: { num: async (prompt: string) => (asked.push(prompt), left.shift() as number | string | null) } as unknown as Ask,
      say: (m: string) => said.push(m),
      setting,
    } as unknown as Ctx;
    try {
      await findCommand("ZOOMFACTOR")!.run(c);
    } catch (e) {
      if (!(e instanceof Cancel)) throw e;
      said.push("*Cancel*");
    }
    return { said, left };
  };
  check("ZOOMFACTOR is a command, ZF its short name", findCommand("ZOOMFACTOR")?.name === "ZOOMFACTOR" && findCommand("zf")?.name === "ZOOMFACTOR");
  const a = await go([20]);
  check("ZOOMFACTOR 20: the setting is 20", kept === 20 && a.said.some((m) => m.includes("20")), a.said);
  check("the question shows the value there is as its default", asked[0].endsWith("<50>"), asked[0]);
  await go([null]);
  check("Enter keeps the value", kept === 20 && asked[1].endsWith("<20>"), asked[1]);
  const b = await go([2, 250, 99.6]);
  check("out of 3 to 100 is said and asked again; a fraction is rounded", kept === 100 && b.said.filter((m) => m.includes("3 to 100")).length === 2 && !b.left.length, b.said);
  const c = await go(["x"]);
  check("anything but a number cancels, the value stays", kept === 100 && c.said.includes("*Cancel*"));
  await go([3]);
  check("the least is 3", kept === 3);
}

console.log(failed ? `${failed} failed, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
