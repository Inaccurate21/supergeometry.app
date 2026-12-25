// Run: npx tsx tests/dwg.test.ts
//
// DWG (and DXF) drawings read into 2D design (src/io/dwg.ts): what the reader gives turned into the app's own
// objects - first on a drawing written out by hand here (every kind, every corner case), then on real files read
// by LibreDWG itself: its own two small samples (the 2000 and the 2018 formats), its example with every kind of
// object, and a drawing of ours saved as DXF and read back.
import { readFileSync } from "node:fs";
import { withPictures, drawingToDraft, dwgVersion, indexColor, linetypeOf, looksLikeDwg, mergeDrawing, nurbsPoints, plainText, readDrawing, readSummary, type DwgDb, type DwgEnt } from "../src/io/dwg";
import { draftToDXF, drawingBody, extents } from "../src/draft2d/render";
import { emptyDraft, type Draft2D, type Ent2D, type V2 } from "../src/draft2d/types";
import { piecesOf, pieceLen, textBox } from "../src/draft2d/geom";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  ok ? passed++ : failed++;
  console.log(ok ? "ok  " : "FAIL", name, typeof info === "string" ? info : JSON.stringify(info));
};
const near = (a: number, b: number, t = 1e-6) => Math.abs(a - b) <= t;
const nearV = (a: V2 | undefined, b: V2, t = 1e-6) => !!a && near(a[0], b[0], t) && near(a[1], b[1], t);
let seq = 0;
const id = () => `t${seq++}`;
const P = (x: number, y: number, z = 0) => ({ x, y, z });
const E = (type: string, o: Record<string, unknown> = {}): DwgEnt => ({ type, layer: "0", colorIndex: 256, lineType: "", lineweight: 29, ...o });
const db = (entities: DwgEnt[], o: Partial<DwgDb> & { units?: number } = {}): DwgDb => ({
  tables: { LAYER: { entries: [{ name: "0", colorIndex: 7, lineType: "Continuous", lineweight: 31, plotFlag: 1 }] }, ...(o.tables ?? {}) },
  header: { INSUNITS: o.units ?? 4 },
  entities,
  ...(o.objects ? { objects: o.objects } : {}),
});
const dist2 = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const only = <K extends Ent2D["t"]>(es: Ent2D[], t: K) => es.filter((e): e is Extract<Ent2D, { t: K }> => e.t === t);

// ---------------------------------------------------------------- the small pieces
{
  check("index colours: the named ones", indexColor(1) === "#ff0000" && indexColor(2) === "#ffff00" && indexColor(3) === "#00ff00" && indexColor(4) === "#00ffff" && indexColor(5) === "#0000ff" && indexColor(6) === "#ff00ff" && indexColor(7) === "#ffffff");
  check("index colours: the wheel (10 red, 30 orange, 50 yellow, 90 green, 130 cyan, 170 blue, 210 magenta)", indexColor(10) === "#ff0000" && indexColor(30) === "#ff7f00" && indexColor(50) === "#ffff00" && indexColor(90) === "#00ff00" && indexColor(130) === "#00ffff" && indexColor(170) === "#0000ff" && indexColor(210) === "#ff00ff", [10, 30, 50, 90, 130, 170, 210].map(indexColor));
  check("index colours: shades and greys", indexColor(12) === "#cc0000" && indexColor(11) === "#ff7f7f" && indexColor(250) === "#333333" && indexColor(255) === "#ffffff", [12, 11, 250, 255].map(indexColor));
  check("every index is a colour", Array.from({ length: 255 }, (_, i) => indexColor(i + 1)).every((c) => /^#[0-9a-f]{6}$/.test(c)));
  check("linetypes by name", linetypeOf("Continuous") === "continuous" && linetypeOf("HIDDEN2") === "hidden" && linetypeOf("CENTERX2") === "center" && linetypeOf("DASHDOT") === "dashdot" && linetypeOf("PHANTOM") === "phantom" && linetypeOf("DOT2") === "dot" && linetypeOf("DASHED") === "dashed" && linetypeOf("BORDER") === "border" && linetypeOf("DIVIDE") === "divide" && linetypeOf("ACAD_ISO02W100") === "dashed");
  check("by layer and by block are no linetype of its own", linetypeOf("ByLayer") === null && linetypeOf("BYBLOCK") === null && linetypeOf("") === null && linetypeOf(undefined) === null);
  check("one of the file's own: dashed if it has dashes, else plain", linetypeOf("MY_LINE", true) === "dashed" && linetypeOf("MY_LINE", false) === "continuous");
  check("paragraph codes: breaks kept, formatting dropped", plainText("{\\fArial|b0|i0;First} line\\PSecond \\H2.5;big\\~one") === "First line\nSecond big one", plainText("{\\fArial|b0|i0;First} line\\PSecond \\H2.5;big\\~one"));
  check("special signs", plainText("%%c20 %%p0.1 45%%d") === "⌀20 ±0.1 45°" && plainText("\\U+00B0C") === "°C" && plainText("\\S1/2;") === "1/2" && plainText("a\\{b\\}") === "a{b}", [plainText("%%c20 %%p0.1 45%%d"), plainText("\\S1/2;"), plainText("a\\{b\\}")]);
  check("a DWG file is known by how it begins", looksLikeDwg(new TextEncoder().encode("AC1032\0\0\0")) && !looksLikeDwg(new TextEncoder().encode("  0\nSECTION")) && !looksLikeDwg(new Uint8Array(3)));
  check("its version in words", dwgVersion(new TextEncoder().encode("AC1015")) === "2000" && dwgVersion(new TextEncoder().encode("AC1032")) === "2018");
  // A quarter circle as a rational curve: every point on it is one unit from the centre.
  const w = Math.SQRT1_2;
  const q = nurbsPoints([[1, 0], [1, 1], [0, 1]], [0, 0, 0, 1, 1, 1], 2, [1, w, 1]);
  check("a curve by control points: its points are on it (a quarter circle stays round)", q.length > 8 && q.every((p) => near(Math.hypot(p[0], p[1]), 1, 1e-9)) && nearV(q[0], [1, 0]) && nearV(q[q.length - 1], [0, 1], 1e-6), q.length);
  const s = nurbsPoints([[0, 0], [10, 0], [20, 0], [30, 0]], [], 3);
  check("knots missing: an even, clamped curve from the first point to the last", nearV(s[0], [0, 0]) && nearV(s[s.length - 1], [30, 0], 1e-6) && s.every((p) => near(p[1], 0)));
}

// ---------------------------------------------------------------- every kind, written out by hand
{
  const r = drawingToDraft(
    db(
      [
        E("LINE", { startPoint: P(0, 0), endPoint: P(10, 5), layer: "Walls", colorIndex: 1, lineType: "HIDDEN", lineweight: 7 }),
        E("CIRCLE", { center: P(5, 5), radius: 2 }),
        E("ARC", { center: P(0, 0), radius: 3, startAngle: 0, endAngle: Math.PI / 2 }),
        E("LWPOLYLINE", { flag: 1, constantWidth: 0.5, vertices: [{ x: 0, y: 0, bulge: 0 }, { x: 4, y: 0, bulge: 1 }, { x: 4, y: 4, bulge: 0 }] }),
        E("ELLIPSE", { center: P(1, 1), majorAxisEndPoint: P(0, 4), axisRatio: 0.5, startAngle: 0, endAngle: Math.PI }),
        E("SPLINE", { flag: 8, degree: 3, fitPoints: [P(0, 0), P(1, 2), P(3, 1)], controlPoints: [], knots: [] }),
        E("POINT", { position: P(7, 8) }),
        E("XLINE", { firstPoint: P(1, 1), unitDirection: P(1, 0) }),
        E("RAY", { firstPoint: P(2, 2), unitDirection: P(0, 1) }),
        E("TEXT", { text: "Plain", startPoint: P(1, 2), endPoint: P(0, 0), textHeight: 3, rotation: 0, halign: 0, valign: 0 }),
        E("TEXT", { text: "Centred", startPoint: P(1, 2), endPoint: P(9, 9), textHeight: 3, rotation: 0, halign: 1, valign: 0 }),
        E("MTEXT", { text: "One\\PTwo", insertionPoint: P(10, 20), textHeight: 2, rectWidth: 30, attachmentPoint: 1, direction: P(1, 0) }),
        E("SOLID", { corner1: P(0, 0), corner2: P(2, 0), corner3: P(0, 2), corner4: P(2, 2) }),
        E("3DSOLID"),
        E("REGION"),
        E("REGION"),
        E("IMAGE"),
        E("SOMETHING_NEW"),
        E("LINE", { startPoint: P(0, 0), endPoint: P(1, 1), isVisible: false }),
        E("LINE", { startPoint: P(0, 0), endPoint: P(1, 1), isInPaperSpace: true }),
        E("LINE", { startPoint: P(0, 0), endPoint: P(1, 0), colorIndex: 256, color: 0x123456 }),
      ],
      {
        tables: {
          LAYER: {
            entries: [
              { name: "0", colorIndex: 7, lineType: "Continuous", lineweight: 31, plotFlag: 1 },
              { name: "Walls", colorIndex: 3, lineType: "DASHED", lineweight: 11, plotFlag: 0, frozen: true, locked: true, off: true },
              { name: "Own", colorIndex: 256, color: 0x00c8ff, lineType: "CENTER", lineweight: 5, plotFlag: 1 },
            ],
          },
          LTYPE: { entries: [{ name: "DASHED", pattern: [1, -1] }] },
        },
      },
    ),
    id,
  );
  const e = r.ents;
  check("units: mm, nothing scaled", r.units === "mm" && r.scale === 1);
  const line = only(e, "line")[0];
  check("a line: its ends, its layer, its own colour, linetype and width", nearV(line.a, [0, 0]) && nearV(line.b, [10, 5]) && line.layer === "Walls" && line.color === "#ff0000" && line.linetype === "hidden" && line.lineweight === 0.25, line);
  const c = only(e, "circle")[0];
  check("a circle; by layer: no colour, linetype or width of its own", nearV(c.c, [5, 5]) && c.r === 2 && c.color === undefined && c.linetype === undefined && c.lineweight === undefined, c);
  const a = only(e, "arc")[0];
  check("an arc: anticlockwise from its start to its end", nearV(a.c, [0, 0]) && a.r === 3 && near(a.a0, 0) && near(a.a1, Math.PI / 2));
  const p = only(e, "pline")[0];
  check("a polyline: closed, its bulge and its width kept", p.closed === true && p.pts.length === 3 && p.bulge?.[1] === 1 && p.width === 0.5, p);
  check("its arc is half a circle (bulge 1)", near(pieceLen(piecesOf(p)[1]), Math.PI * 2, 1e-9), pieceLen(piecesOf(p)[1]));
  const el = only(e, "ellipse")[0];
  check("an ellipse: half axes from its long axis and ratio, turned as that axis, its part kept", nearV(el.c, [1, 1]) && near(el.rx, 4) && near(el.ry, 2) && near(el.rot, Math.PI / 2) && near(el.a0 ?? -1, 0) && near(el.a1 ?? -1, Math.PI), el);
  check("a spline through its fit points", only(e, "spline")[0].pts.length === 3 && nearV(only(e, "spline")[0].pts[1], [1, 2]));
  check("a point", nearV(only(e, "point")[0].p, [7, 8]));
  const xl = only(e, "xline");
  check("a construction line and a ray", xl.length === 2 && !xl[0].ray && xl[1].ray === true && nearV(xl[1].d, [0, 1]), xl);
  const tx = only(e, "text");
  check("text on its baseline, left", tx[0].text === "Plain" && nearV(tx[0].p, [1, 2]) && tx[0].h === 3 && tx[0].align === undefined);
  check("text centred: placed by its second point", tx[1].align === "center" && nearV(tx[1].p, [9, 9]));
  check("a paragraph: its lines, from its top corner down to the first baseline, wrapped at its width", tx[2].text === "One\nTwo" && nearV(tx[2].p, [10, 18]) && tx[2].width === 30, tx[2]);
  const so = only(e, "hatch")[0];
  check("a filled quadrilateral: a solid hatch round its four corners in order", so.pattern === "solid" && so.loops[0].length === 4 && nearV(so.loops[0][2], [2, 2]) && nearV(so.loops[0][3], [0, 2]), so.loops[0]);
  check("what is not read is counted by kind", r.left["3D solids"] === 1 && r.left["regions"] === 2 && r.left["raster pictures"] === 1 && r.left["other objects"] === 1 && r.left["hidden objects"] === 1 && !r.left["objects on sheets (paper space)"], r.left);
  // (Since 24.12 what is on the file's sheets is brought - a block of each sheet, beside the drawing - not counted as left out.)
  check("the line on the file's sheet: in a block of that sheet, put beside the drawing", r.made.sheets === 1 && only(e, "insert").some((i) => r.blocks[i.block]?.ents.some((x) => x.t === "line")), r.made);
  check("a colour of its own that is no index", only(e, "line")[1].color === "#123456", only(e, "line")[1]);
  check("what was made is counted by kind", r.made.line === 2 && r.made.text === 3 && r.made.hatch === 1, r.made);
  const walls = r.layers.find((l) => l.name === "Walls")!;
  check("a layer: colour by its index, dashed, 0.5 wide, off, frozen, locked, not printed", walls.color === "#00ff00" && walls.linetype === "dashed" && walls.lineweight === 0.5 && !walls.on && walls.frozen && walls.locked && !walls.plot, walls);
  const own = r.layers.find((l) => l.name === "Own")!;
  check("a layer with a colour of its own (no index): that very colour", own.color === "#00c8ff" && own.linetype === "center" && own.lineweight === 0.18, own);
  check("the default width is the layer's own default", r.layers[0].lineweight === -1 && r.layers[0].on && r.layers[0].plot);
  const txt = readSummary(r);
  check("in words: how much, and what was left out", /^Objects read: \d+, layers: 3(, blocks: 1)?\. Left out: /.test(txt) && txt.includes("regions: 2") && txt.includes("3D solids: 1"), txt);
}

// ---------------------------------------------------------------- units, and a plane that looks the other way
{
  const r = drawingToDraft(db([E("LINE", { startPoint: P(1, 2), endPoint: P(3, 4) }), E("CIRCLE", { center: P(1, 0), radius: 2 }), E("TEXT", { text: "t", startPoint: P(0, 0), textHeight: 0.5 })], { units: 1 }), id);
  const l = only(r.ents, "line")[0];
  check("drawn in inches: every size 25.4 times", r.units === "inches" && r.scale === 25.4 && nearV(l.a, [25.4, 50.8]) && near(only(r.ents, "circle")[0].r, 50.8) && near(only(r.ents, "text")[0].h, 12.7), l);
  check("said so in words", readSummary(r).includes("(drawn in inches, sized in mm)"), readSummary(r));
  const m = drawingToDraft(db([E("LINE", { startPoint: P(1, 0), endPoint: P(2, 0) })], { units: 6 }), id);
  check("drawn in metres: 1000 times", nearV(only(m.ents, "line")[0].b, [2000, 0]));
  const none = drawingToDraft(db([E("LINE", { startPoint: P(1, 0), endPoint: P(2, 0) })], { units: 0 }), id);
  check("no units in the file: as its numbers are", none.units === null && none.scale === 1 && !readSummary(none).includes("sized in mm"));
  const f = drawingToDraft(db([E("CIRCLE", { center: P(5, 1), radius: 1, extrusionDirection: P(0, 0, -1) }), E("ARC", { center: P(5, 0), radius: 2, startAngle: 0, endAngle: Math.PI / 2, extrusionDirection: P(0, 0, -1) }), E("LWPOLYLINE", { flag: 0, vertices: [{ x: 1, y: 0, bulge: 0.5 }, { x: 3, y: 0, bulge: 0 }], extrusionDirection: P(0, 0, -1) })]), id);
  const fa = only(f.ents, "arc")[0];
  check("drawn on a plane facing down: mirrored left to right (a circle's centre, an arc's sweep, a polyline's bulge)", nearV(only(f.ents, "circle")[0].c, [-5, 1]) && nearV(fa.c, [-5, 0]) && near(fa.a0, Math.PI / 2) && near(fa.a1, Math.PI) && nearV(only(f.ents, "pline")[0].pts[1], [-3, 0]) && only(f.ents, "pline")[0].bulge?.[0] === -0.5, f.ents);
}

// ---------------------------------------------------------------- dimensions
{
  const D = (o: Record<string, unknown>) => E("DIMENSION", { name: "*D1", styleName: "S", text: "", measurement: 0, ...o });
  const r = drawingToDraft(
    db(
      [
        D({ dimensionType: 32, subDefinitionPoint1: P(0, 0), subDefinitionPoint2: P(10, 2), definitionPoint: P(10, 8), rotationAngle: 0 }),
        D({ dimensionType: 0, subDefinitionPoint1: P(0, 0), subDefinitionPoint2: P(10, 2), definitionPoint: P(15, 2), rotationAngle: Math.PI / 2 }),
        D({ dimensionType: 33, subDefinitionPoint1: P(0, 0), subDefinitionPoint2: P(3, 4), definitionPoint: P(2, 6) }),
        D({ dimensionType: 4, definitionPoint: P(5, 5), centerPoint: P(8, 5), textPoint: P(10, 6) }),
        D({ dimensionType: 3, definitionPoint: P(2, 5), centerPoint: P(8, 5), textPoint: P(10, 6), text: "<> H7", measurement: 6 }),
        D({ dimensionType: 5, subDefinitionPoint1: P(5, 0), subDefinitionPoint2: P(0, 5), centerPoint: P(0, 0), definitionPoint: P(3, 3) }),
        D({ dimensionType: 2, subDefinitionPoint1: P(0, 0), subDefinitionPoint2: P(5, 0), centerPoint: P(0, 0), definitionPoint: P(0, 5), arcPoint: P(2, 2) }),
        D({ dimensionType: 0, subDefinitionPoint1: P(0, 0), subDefinitionPoint2: P(10, 2), definitionPoint: P(5, 5), rotationAngle: 0.5 }),
        D({ dimensionType: 6, subDefinitionPoint1: P(0, 0), subDefinitionPoint2: P(1, 1), definitionPoint: P(0, 0), name: "*D2" }),
      ],
      {
        tables: {
          DIMSTYLE: { entries: [{ name: "S", DIMTXT: 3, DIMASZ: 2, DIMSCALE: 2 }] },
          BLOCK_RECORD: {
            entries: [
              { name: "*D1", basePoint: P(0, 0), entities: [E("LINE", { startPoint: P(0, 0), endPoint: P(1, 0) }), E("MTEXT", { text: "9.5", insertionPoint: P(0, 1), textHeight: 1, attachmentPoint: 5 })] },
              { name: "*D2", basePoint: P(0, 0), entities: [] },
            ],
          },
        },
      },
    ),
    id,
  );
  const d = only(r.ents, "dim");
  check("a dimension along x: linear, across", d[0].kind === "linear" && d[0].dir === "h" && nearV(d[0].a, [0, 0]) && nearV(d[0].b, [10, 2]) && nearV(d[0].at, [10, 8]), d[0]);
  check("its text height and arrows are the file's style's (times its scale)", d[0].h === 6 && d[0].arrow === 4);
  check("a dimension along y: linear, up and down", d[1].kind === "linear" && d[1].dir === "v");
  check("an aligned one", d[2].kind === "aligned" && nearV(d[2].b, [3, 4]));
  check("a radius: its centre and the point on the circle", d[3].kind === "radius" && nearV(d[3].c, [5, 5]) && nearV(d[3].a, [8, 5]));
  check("a diameter: its centre is half way; words typed round the measure keep the measure", d[4].kind === "diameter" && nearV(d[4].c, [5, 5]) && d[4].text === "6 H7", d[4]);
  check("an angle by three points", d[5].kind === "angular" && nearV(d[5].c, [0, 0]) && nearV(d[5].a, [5, 0]) && nearV(d[5].b, [0, 5]));
  check("an angle between two lines: its vertex where they meet", d[6].kind === "angular" && nearV(d[6].c, [0, 0]) && nearV(d[6].a, [5, 0]) && nearV(d[6].b, [0, 5]) && nearV(d[6].at, [2, 2]), d[6]);
  check("seven kept as dimensions; one turned to an odd angle kept as it was drawn (its line and its text)", d.length === 7 && only(r.ents, "line").length === 1 && only(r.ents, "text").some((t) => t.text === "9.5"), r.made);
  check("one that cannot be read at all is counted", r.left["dimensions that could not be read"] === 1, r.left);
}

// ---------------------------------------------------------------- hatches
{
  const r = drawingToDraft(
    db([
      E("HATCH", { patternName: "ANSI31", solidFill: 0, patternScale: 2, patternAngle: 0.5, boundaryPaths: [{ boundaryPathTypeFlag: 2, isClosed: true, vertices: [{ x: 0, y: 0, bulge: 0 }, { x: 10, y: 0, bulge: 0 }, { x: 10, y: 10, bulge: 0 }, { x: 0, y: 10, bulge: 0 }] }, { boundaryPathTypeFlag: 2, isClosed: true, vertices: [{ x: 4, y: 5, bulge: 1 }, { x: 6, y: 5, bulge: 1 }] }] }),
      E("HATCH", { patternName: "SOLID", solidFill: 1, boundaryPaths: [{ boundaryPathTypeFlag: 1, edges: [{ type: 1, start: P(0, 0), end: P(4, 0) }, { type: 2, center: P(4, 2), radius: 2, startAngle: -Math.PI / 2, endAngle: Math.PI / 2, isCCW: true }, { type: 1, start: P(4, 4), end: P(0, 4) }, { type: 1, start: P(0, 4), end: P(0, 0) }] }] }),
      E("HATCH", { patternName: "AR-BRSTD", solidFill: 0, boundaryPaths: [{ boundaryPathTypeFlag: 1, edges: [{ type: 1, start: P(0, 0), end: P(1, 0) }, { type: 1, start: P(1, 0), end: P(1, 1) }, { type: 1, start: P(1, 1), end: P(0, 0) }] }] }),
      E("HATCH", { patternName: "ANSI31", boundaryPaths: [] }),
    ]),
    id,
  );
  const h = only(r.ents, "hatch");
  check("a hatch: its pattern, scale and angle; its outline and its hole", h[0].pattern === "ansi31" && h[0].scale === 2 && h[0].angle === 0.5 && h[0].loops.length === 2 && h[0].loops[0].length === 4, h[0].loops.map((l) => l.length));
  check("a round hole (two arcs) becomes points on the circle", h[0].loops[1].length >= 12 && h[0].loops[1].every((p) => near(Math.hypot(p[0] - 5, p[1] - 5), 1, 1e-9)), h[0].loops[1].length);
  check("an outline of edges: lines and an arc, in order", h[1].pattern === "solid" && h[1].loops[0].length > 8 && nearV(h[1].loops[0][0], [0, 0]) && h[1].loops[0].some((p) => nearV(p, [6, 2], 1e-9)), h[1].loops[0].length);
  check("a pattern we have no like of: the nearest of ours", h[2].pattern === "brick");
  check("a hatch with no outline is counted", h.length === 3 && r.left["hatches with no outline"] === 1, r.left);
}

// ---------------------------------------------------------------- blocks
{
  const r = drawingToDraft(
    db(
      [
        E("INSERT", { name: "Door", insertionPoint: P(10, 20), xScale: 2, yScale: 1, rotation: 0.3, columnCount: 1, rowCount: 1, layer: "A" }),
        E("INSERT", { name: "Door", insertionPoint: P(0, 0), xScale: 1, yScale: 1, rotation: 0, columnCount: 3, rowCount: 2, columnSpacing: 10, rowSpacing: 5, attribs: [E("ATTRIB", { text: "D-01", startPoint: P(1, 1), textHeight: 2 })] }),
        E("INSERT", { name: "*U7", insertionPoint: P(0, 0), xScale: 1, yScale: 1, rotation: 0 }),
        E("INSERT", { name: "Loop", insertionPoint: P(0, 0), xScale: 1, yScale: 1, rotation: 0 }),
        E("INSERT", { name: "Missing", insertionPoint: P(0, 0) }),
        E("ATTDEF", { text: "TAG", startPoint: P(0, 0), textHeight: 2 }),
      ],
      {
        tables: {
          BLOCK_RECORD: {
            entries: [
              { name: "*Model_Space", entities: [] },
              { name: "*Paper_Space", entities: [E("LINE", { startPoint: P(0, 0), endPoint: P(1, 1) }), E("VIEWPORT")] },
              { name: "Door", basePoint: P(1, 0), entities: [E("LINE", { startPoint: P(0, 0), endPoint: P(1, 0) }), E("INSERT", { name: "Knob", insertionPoint: P(0.5, 0), xScale: 1, yScale: 1, rotation: 0 })] },
              { name: "Knob", basePoint: P(0, 0), entities: [E("CIRCLE", { center: P(0, 0), radius: 0.1 })] },
              { name: "*U7", basePoint: P(0, 0), entities: [E("LINE", { startPoint: P(0, 0), endPoint: P(2, 0) })] },
              { name: "Loop", basePoint: P(0, 0), entities: [E("INSERT", { name: "Loop", insertionPoint: P(1, 1) })] },
              { name: "Unused", basePoint: P(0, 0), entities: [E("LINE", { startPoint: P(0, 0), endPoint: P(1, 0) })] },
            ],
          },
        },
      },
    ),
    id,
  );
  const ins = only(r.ents, "insert");
  check("a block put in: where, how big, how turned", ins[0].block === "Door" && nearV(ins[0].p, [10, 20]) && ins[0].sx === 2 && ins[0].sy === 1 && ins[0].rot === 0.3 && ins[0].layer === "A", ins[0]);
  check("its own layer is made when the file's table has none of that name", r.layers.some((l) => l.name === "A"));
  check("the block: its base point and its objects, one in another", nearV(r.blocks.Door.base, [1, 0]) && r.blocks.Door.ents.length === 2 && r.blocks.Door.ents[1].t === "insert" && r.blocks.Knob.ents[0].t === "circle", Object.keys(r.blocks));
  check("put in rows and columns: one of ours for each (3 × 2)", ins.filter((i) => i.block === "Door").length === 7 && ins.some((i) => i.block === "Door" && nearV(i.p, [20, 5])));
  check("its own values of the attributes come as texts; a definition alone in the drawing does not", only(r.ents, "text").length === 1 && only(r.ents, "text")[0].text === "D-01");
  check("a nameless block keeps a name we can use", !!r.blocks._U7 && ins.some((i) => i.block === "_U7"));
  check("a block that puts in itself does not loop: it has no such insert inside", !!r.blocks.Loop && r.blocks.Loop.ents.length === 0, r.blocks.Loop);
  check("a block that is not in the file is counted", r.left["blocks that could not be read"] === 1, r.left);
  check("blocks nobody puts in are not brought", !r.blocks.Unused);
  // (Since 24.12 a sheet is brought as a block of what is on it - its viewport's frame not, as this one has no size.)
  const sheet = r.blocks._Paper_Space;
  check("what is on the file's sheet comes as a block of it, put to the right of the drawing", !!sheet && sheet.ents.length === 1 && sheet.ents[0].t === "line" && ins.some((i) => i.block === "_Paper_Space" && i.p[0] > 2) && !r.left["objects on sheets (paper space)"], { sheet, left: r.left });

  // Into a drawing that has a layer and a block of those names already.
  const d: Draft2D = emptyDraft();
  d.layers.push({ name: "A", color: "#123456", linetype: "dashed", lineweight: 1, on: true, frozen: false, locked: false, plot: true });
  d.blocks.Door = { base: [0, 0], ents: [{ id: "x", layer: "0", t: "circle", c: [0, 0], r: 9 }] };
  d.blocks.Knob = structuredClone(r.blocks.Knob);
  const before = d.ents.length;
  mergeDrawing(d, r);
  check("merged: a layer of the same name stays as the drawing has it", d.layers.filter((l) => l.name === "A").length === 1 && d.layers.find((l) => l.name === "A")!.color === "#123456");
  check("merged: a different block of the same name gets a name of its own, and its inserts follow", d.blocks.Door.ents[0].t === "circle" && !!d.blocks.Door_2 && only(d.ents, "insert").filter((i) => i.block === "Door_2").length === 7 && !only(d.ents, "insert").some((i) => i.block === "Door"), Object.keys(d.blocks));
  check("merged: the same block is not doubled", !d.blocks.Knob_2);
  check("merged: every object came in", d.ents.length === before + r.ents.length);
}

// ---------------------------------------------------------------- real files, read by LibreDWG
const bytes = (name: string): ArrayBuffer => {
  const b = readFileSync(new URL(`./fixtures/dwg/${name}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const kinds = (es: Ent2D[]) => {
  const k: Record<string, number> = {};
  for (const e of es) k[e.t] = (k[e.t] ?? 0) + 1;
  return k;
};
{
  const said: string[] = [];
  for (const name of ["sample_2000.dwg", "sample_2018.dwg"]) {
    const r = await readDrawing(bytes(name), name, id, (t) => said.push(t));
    const k = kinds(r.ents);
    check(`${name}: three lines, a circle, a polyline and a text`, r.ents.length === 6 && k.line === 3 && k.circle === 1 && k.pline === 1 && k.text === 1, k);
    const layer = r.layers.find((l) => l.name === "Tavolo 1");
    check(`${name}: its layers, the second one yellow`, r.layers.length === 2 && r.layers[0].name === "0" && layer?.color === "#ffff00" && layer.on && layer.plot, r.layers);
    check(`${name}: drawn in mm; nothing left out`, r.units === "mm" && r.scale === 1 && !Object.keys(r.left).length, r.left);
    const c = only(r.ents, "circle")[0];
    check(`${name}: the circle is on the yellow layer with no colour of its own; its radius 20`, c.layer === "Tavolo 1" && c.color === undefined && near(c.r, 20, 1e-6), c);
    const t = only(r.ents, "text")[0];
    check(`${name}: the text's words and height`, t.text.startsWith("Jen teksto simpla") && near(t.h, 5, 1e-9), t);
    const d = { ...emptyDraft(), layers: r.layers, ents: r.ents };
    const ex = extents(d, true)!;
    check(`${name}: its size (some 270 × 280 mm)`, near(ex[1][0] - ex[0][0], 270, 4) && near(ex[1][1] - ex[0][1], 280, 4), ex);
  }
  check("what the reader is doing is told in words", said.includes("Fetching the drawing reader (once)…") && said.includes("Reading the drawing…"), said);
}
{
  const r = await readDrawing(bytes("example_2018.dwg"), "example_2018.dwg", id);
  const k = kinds(r.ents);
  check("the example with every kind of object: each of ours is there", ["line", "pline", "arc", "spline", "ellipse", "point", "text", "insert", "hatch", "dim", "xline"].every((t) => (k[t] ?? 0) > 0), k);
  check("its layers with their colours", r.layers.find((l) => l.name === "Tavolo 2")?.color === "#ffff00" && r.layers.find((l) => l.name === "Tavolo 3")?.color === "#00ffff" && r.layers.find((l) => l.name === "Defpoints")?.plot === false, r.layers.map((l) => `${l.name} ${l.color}`));
  check("its blocks, with what is in them", (r.blocks.bloko?.ents.length ?? 0) > 0 && (r.blocks.CIRKLO_PUNKTOJ?.ents.length ?? 0) > 0, Object.keys(r.blocks));
  const dims = only(r.ents, "dim").map((d) => d.kind);
  check("its dimensions: aligned, linear and angular kept as dimensions", dims.includes("aligned") && dims.includes("linear") && dims.includes("angular") && dims.length >= 6, dims);
  check("what it cannot bring is said, by kind", r.left["3D solids"] === 1 && r.left["regions"] === 2 && r.left["viewports"] === 2 && !r.left["multileaders"] && !r.left["multilines"], r.left);
  // (Since 24.12: its multileader and its multiline read.)
  const ml = only(r.ents, "leader").find((l) => l.text === "xx\nxx");
  check("its multileader: from its tip to the landing, then its two lines of text, 4 high", !!ml && nearV(ml.pts[0], [-2577.704248811191, 142.4285046562727], 1e-6) && nearV(ml.pts[ml.pts.length - 1], [-2239.1284406528, 607.2183823688756], 1e-6) && ml.h === 4, ml);
  const mls = only(r.ents, "pline").filter((p) => p.layer === "Tavolo 3" && p.closed && p.pts.length === 4 && near(p.pts[0][0], 3467.9026458660665, 40));
  check("its multiline: its two lines, closed, through its four corners, the second 36 off the first at the start", mls.length === 2 && near(dist2(mls[0].pts[0], mls[1].pts[0]), 35.955477624986116, 1e-6), mls.map((p) => p.pts[0]));
  check("no object with a number that is not one", !r.ents.some((e) => /null|NaN/.test(JSON.stringify(e))) && !Object.values(r.blocks).some((b) => /null|NaN/.test(JSON.stringify(b))));
  check("the multi-line text: its three lines", only(r.ents, "text").some((t) => t.text.split("\n").length === 3), only(r.ents, "text").map((t) => t.text.slice(0, 20)));
  const d = { ...emptyDraft(), layers: r.layers, ents: r.ents, blocks: r.blocks };
  check("it can be saved as DXF", draftToDXF(d).length > 10000);
}

// ---------------------------------------------------------------- a file that is no drawing
{
  const junk = new TextEncoder().encode("AC1032 this is not really a drawing, only its first letters are").buffer as ArrayBuffer;
  let said = "";
  try {
    await readDrawing(junk, "broken.dwg", id);
  } catch (e) {
    said = (e as Error).message;
  }
  check("a damaged DWG is refused in words", said.startsWith("This DWG file could not be read"), said);
  said = "";
  try {
    await readDrawing(new TextEncoder().encode("hello, I am a text file").buffer as ArrayBuffer, "notes.dwg", id);
  } catch (e) {
    said = (e as Error).message;
  }
  check("a file that only has the name of one is refused in words", said.startsWith("This is not a DWG file"), said);
  const half = bytes("sample_2018.dwg").slice(0, 3000);
  let threw = "";
  let got = -1;
  try {
    got = (await readDrawing(half, "half.dwg", id)).ents.length;
  } catch (e) {
    threw = (e as Error).message;
  }
  check("half a file: refused in words, or what could be read - never a crash", threw.startsWith("This DWG file could not be read") || got >= 0, { threw, got });
  // (And the reader still reads after those.)
  check("the reader still works after them", (await readDrawing(bytes("sample_2018.dwg"), "sample_2018.dwg", id)).ents.length === 6);
}

// ---------------------------------------------------------------- our own drawing: saved as DXF, opened again
{
  const d = emptyDraft();
  d.layers.push({ name: "Ściany nośne", color: "#12ab56", linetype: "dashdot", lineweight: 0.7, on: false, frozen: true, locked: true, plot: false });
  d.ents.push(
    { id: "a", layer: "Outlines", t: "line", a: [0, 0], b: [100, 0] },
    { id: "b", layer: "Hidden", t: "circle", c: [50, 50], r: 20 },
    { id: "c", layer: "Centre", t: "arc", c: [0, 0], r: 30, a0: 0.2, a1: 1.9, color: "#ff0000", linetype: "dashed", lineweight: 0.35 },
    { id: "d", layer: "0", t: "pline", pts: [[0, 0], [40, 0], [40, 30]], bulge: [0, 0.5, 0], closed: true, color: "#8040c0" },
    { id: "e", layer: "Text", t: "text", p: [10, 80], text: "Zażółć gęślą jaźń", h: 5 },
    { id: "g", layer: "Ściany nośne", t: "ellipse", c: [120, 40], rx: 30, ry: 10, rot: 0.3 },
    { id: "h", layer: "0", t: "point", p: [5, 6] },
    { id: "i", layer: "0", t: "ellipse", c: [0, 100], rx: 20, ry: 8, rot: 0, a0: 0.5, a1: 2.5 },
  );
  const dxf = draftToDXF(d);
  const back = await readDrawing(new TextEncoder().encode(dxf).buffer as ArrayBuffer, "ours.dxf", id);
  const again: Draft2D = { ...emptyDraft(), layers: back.layers, ents: back.ents, blocks: back.blocks };
  check("saved as DXF and opened again: the same layers, each with its colour, linetype, width and switches", JSON.stringify(again.layers) === JSON.stringify(d.layers), again.layers.filter((l, i) => JSON.stringify(l) !== JSON.stringify(d.layers[i])));
  check("the same objects, kind by kind", JSON.stringify(kinds(again.ents)) === JSON.stringify(kinds(d.ents)), [kinds(again.ents), kinds(d.ents)]);
  // (Whatever order its parts are in; sizes to a thousandth of a mm - a file keeps six places of a ratio.)
  const strip = (e: Ent2D) => JSON.stringify(Object.fromEntries(Object.entries({ ...e, id: "" }).sort(([x], [y]) => (x < y ? -1 : 1))), (_k, v) => (typeof v === "number" ? Math.round(v * 1e3) / 1e3 : v));
  const same = d.ents.map((e, i) => strip(e) === strip(again.ents[i]));
  check("each object as it was: its place and size, layer, colour, linetype and width", same.every(Boolean), d.ents.map((e, i) => (same[i] ? null : [strip(e), strip(again.ents[i])])).filter(Boolean));
  check("saved again it is the same file", draftToDXF(again) === dxf);
  check("the words of the text, with their Polish letters", only(again.ents, "text")[0].text === "Zażółć gęślą jaźń", only(again.ents, "text")[0].text);
}

// ---------------------------------------------------------------- multileaders, multilines, pictures and sheets (24.12)
{
  const r = drawingToDraft(
    db(
      [
        // Two arms meeting at (10, 10), a landing 2 along x, its text; and one pointing out a block.
        E("MULTILEADER", { hasMText: true, textContent: "{\\fArial;Pin}\\PØ4", textHeight: 2.5, contentScale: 1, arrowheadSize: 3, doglegEnabled: true, leaderSections: [{ lastLeaderLinePoint: P(10, 10), doglegVector: P(1, 0), doglegLength: 2, leaderLines: [{ vertices: [P(0, 0)] }, { vertices: [P(0, 20), P(5, 15)] }] }] }),
        E("MULTILEADER", { hasMText: false, hasBlock: true, blockContent: { blockContentId: "B1", position: P(30, 30), scale: P(2, 2, 1), rotation: 0 }, leaderSections: [{ lastLeaderLinePoint: P(28, 30), leaderLines: [{ vertices: [P(20, 20)] }] }] }),
        // An open multiline of three lines (offsets 0, 1 and -1), along x then up.
        E("MLINE", { flags: 1, vertices: [
          { vertex: P(0, 50), miterDirection: P(0, 1), lines: [{ segmentParams: [0, 0] }, { segmentParams: [1, 0] }, { segmentParams: [-1, 0] }] },
          { vertex: P(10, 50), miterDirection: P(-Math.SQRT1_2, Math.SQRT1_2), lines: [{ segmentParams: [0, 0] }, { segmentParams: [Math.SQRT2, 0] }, { segmentParams: [-Math.SQRT2, 0] }] },
          { vertex: P(10, 60), miterDirection: P(-1, 0), lines: [{ segmentParams: [0, 0] }, { segmentParams: [1, 0] }, { segmentParams: [-1, 0] }] },
        ] }),
        // A picture 200 x 100 pixels of 0.1 each, from (50, 0): its frame, and its file's name.
        E("IMAGE", { position: P(50, 0), uPixel: P(0.1, 0), vPixel: P(0, 0.1), imageSize: { x: 200, y: 100 }, imageDefHandle: "I1" }),
      ],
      {
        tables: {
          LAYER: { entries: [{ name: "0", colorIndex: 7, lineType: "Continuous", lineweight: 31, plotFlag: 1 }] },
          BLOCK_RECORD: {
            entries: [
              { name: "Tag", handle: "B1", basePoint: P(0, 0), entities: [E("CIRCLE", { center: P(0, 0), radius: 1 })] },
              { name: "*Paper_Space", handle: "P1", entities: [E("VIEWPORT", { viewportCenter: P(100, 100), width: 270, height: 200, viewportId: 1 }), E("VIEWPORT", { viewportCenter: P(80, 90), width: 100, height: 60, viewportId: 2 }), E("TEXT", { text: "Title", startPoint: P(200, 10), textHeight: 5 })] },
              { name: "*Paper_Space0", handle: "P2", entities: [E("VIEWPORT", { viewportCenter: P(100, 100), width: 270, height: 200, viewportId: 1 })] },
            ],
          },
        },
        objects: { LAYOUT: [{ layoutName: "Arkusz A4", paperSpaceTableId: "P1", minLimit: { x: 0, y: 0 }, maxLimit: { x: 297, y: 210 } }, { layoutName: "Pusty", paperSpaceTableId: "P2" }], IMAGEDEF: [{ handle: "I1", fileName: "C:\\rysunki\\plan.png" }] },
      },
    ),
    id,
  );
  const ls = only(r.ents, "leader");
  check("a multileader: from its first arm's tip through where the arms meet to its landing, its text without format codes", ls.length >= 1 && nearV(ls[0].pts[0], [0, 0]) && nearV(ls[0].pts[1], [10, 10]) && nearV(ls[0].pts[2], [12, 10]) && ls[0].text === "Pin\nØ4" && ls[0].h === 2.5 && ls[0].arrow === 3, ls[0]);
  check("its second arm: from its tip, through its bend, to where the arms meet", ls[0].more?.length === 1 && nearV(ls[0].more[0][0], [0, 20]) && nearV(ls[0].more[0][1], [5, 15]), ls[0].more);
  const tag = only(r.ents, "insert").find((i) => i.block === "Tag");
  check("a multileader pointing out a block: its leader, and the block where it stands, twice the size", ls.length === 2 && ls[1].text === "" && !!tag && nearV(tag.p, [30, 30]) && tag.sx === 2, { ls, tag });
  const ml = only(r.ents, "pline").filter((p) => p.pts.length === 3);
  check("a multiline: its three lines, open, each its offset off the middle one along the mitres", ml.length === 3 && ml.every((p) => !p.closed) && nearV(ml[0].pts[1], [10, 50]) && nearV(ml[1].pts[0], [0, 51]) && nearV(ml[1].pts[1], [9, 51]) && nearV(ml[1].pts[2], [9, 60]) && nearV(ml[2].pts[1], [11, 49]), ml.map((p) => p.pts));
  const frame = only(r.ents, "pline").find((p) => p.closed && p.pts.length === 4 && nearV(p.pts[0], [50, 0]));
  check("a picture: its frame, 20 x 10, where it lies", !!frame && nearV(frame.pts[2], [70, 10]), frame);
  check("and its file's name in it (the picture is a file beside the drawing); said so", only(r.ents, "text").some((t) => t.text === "plan.png") && r.left["raster pictures (their files are not in the drawing: their frames drawn)"] === 1, r.left);
  const sheets = only(r.ents, "insert").filter((i) => /Arkusz|Pusty/.test(r.blocks[i.block]?.description ?? ""));
  const a4 = r.blocks[sheets[0]?.block];
  check("a sheet with something of its own: a block named after it - its paper's edge, its viewport's frame (not the sheet's own), its title", sheets.length === 1 && sheets[0].block === "_Arkusz A4" && !!a4 && only(a4.ents, "text")[0]?.text === "Title" && only(a4.ents, "pline").length === 2 && only(a4.ents, "pline").some((p) => nearV(p.pts[2], [297, 210])) && only(a4.ents, "pline").some((p) => nearV(p.pts[0], [30, 60])), { sheets, a4 });
  check("a sheet of only views: not brought", !Object.keys(r.blocks).some((b) => /Pusty/.test(b)) && r.made.sheets === 1);
  check("the sheet beside the drawing, to its right", sheets[0].p[0] > 70, sheets[0]?.p);
  // The picture's file given with the drawing (its name in another letter case): the picture in its frame.
  const put = withPictures(r, new Map([["PLAN.PNG", "data:image/png;base64,AAAA"]]));
  const img = only(r.ents, "image")[0];
  check("its picture's file given with it: the picture in its frame, where it lies, as big; frame and name gone", put === 1 && !!img && nearV(img.p, [50, 0]) && near(img.w, 20) && near(img.hgt, 10) && img.src.startsWith("data:image/png") && !only(r.ents, "text").some((t) => t.text === "plan.png") && !r.left["raster pictures (their files are not in the drawing: their frames drawn)"] && r.made.image === 1, { img, left: r.left });
  check("a file of another name: nothing put in", withPictures(r, new Map([["other.png", "data:,"]])) === 0);
}
// A sheet's views of the drawing: what is wholly in each one's window, scaled to fill its frame.
{
  const vp = (o: Record<string, unknown>) => E("VIEWPORT", { viewportCenter: P(100, 100), width: 100, height: 60, viewportId: 2, status: 1, displayCenter: P(5, 5), viewHeight: 15, viewDirection: P(0, 0, 1), ...o });
  const r = drawingToDraft(
    db(
      [
        E("CIRCLE", { center: P(5, 5), radius: 1 }),
        E("LINE", { startPoint: P(0, 0), endPoint: P(10, 0) }),
        E("LINE", { startPoint: P(100, 100), endPoint: P(110, 100) }),
        E("LINE", { startPoint: P(8, 8), endPoint: P(30, 8) }),
        // A polyline in, out and back in again; a circle the window's edge cuts.
        E("LWPOLYLINE", { vertices: [{ x: 0, y: 10 }, { x: 30, y: 10 }, { x: 30, y: 11 }, { x: 0, y: 11 }], flag: 0 }),
        E("CIRCLE", { center: P(17, 0), radius: 2 }),
        // An ellipse across the window's left side.
        E("ELLIPSE", { center: P(-7.5, 6), majorAxisEndPoint: P(2, 0), axisRatio: 0.5, startAngle: 0, endAngle: 2 * Math.PI }),
      ],
      {
        tables: {
          LAYER: { entries: [{ name: "0", colorIndex: 7, lineType: "Continuous", lineweight: 31, plotFlag: 1 }] },
          BLOCK_RECORD: {
            entries: [
              // Only views: the plan, one turned a quarter, and one from the side.
              { name: "*Paper_Space", handle: "P1", entities: [vp({}), vp({ viewportCenter: P(250, 100), viewTwistAngle: Math.PI / 2 }), vp({ viewportCenter: P(400, 100), viewDirection: P(1, 0, 0) })] },
            ],
          },
        },
        objects: { LAYOUT: [{ layoutName: "Widoki", paperSpaceTableId: "P1" }] },
      },
    ),
    id,
  );
  const sheet = only(r.ents, "insert").find((i) => r.blocks[i.block]?.description === "Widoki");
  const own = sheet ? r.blocks[sheet.block].ents : [];
  const views = only(own, "insert");
  const plan = views[0], v = plan && r.blocks[plan.block];
  check("a sheet of only views of the drawing: brought, with them", !!sheet && views.length === 2 && only(own, "pline").length === 3, { own });
  check("a view: what is wholly in its window, its centre at the frame's, scaled to fill it (60 / 15)", !!v && nearV(v.base, [5, 5]) && nearV(plan.p, [100, 100]) && near(plan.sx, 4) && only(v.ents, "circle").length === 1 && only(v.ents, "line").some((l) => nearV(l.a, [0, 0]) && nearV(l.b, [10, 0])), { plan, v });
  // (Changed on purpose, 24.12: straight lines the window's edge cuts are now cut to it, not left out.)
  check("a line the window's edge cuts: the part of it in the window", only(v.ents, "line").some((l) => nearV(l.a, [8, 8]) && nearV(l.b, [17.5, 8])) && !only(v.ents, "line").some((l) => l.b[0] > 17.5 + 1e-9), only(v.ents, "line"));
  check("a polyline out of the window and back: the stretches in it, each a polyline", only(v.ents, "pline").filter((p) => !p.pts.some((q) => q[0] < -6)).length === 2 && only(v.ents, "pline").every((p) => !p.closed && p.pts.every((q) => q[0] <= 17.5 + 1e-9)), only(v.ents, "pline").map((p) => p.pts));
  // (Changed on purpose, 24.12: circles and arcs the window's edge cuts are now cut to it too.)
  const arcs = only(v.ents, "arc");
  const inWin = (p: number[]) => p[0] >= -7.5 - 1e-9 && p[0] <= 17.5 + 1e-9 && p[1] >= -2.5 - 1e-9 && p[1] <= 12.5 + 1e-9;
  // (Changed on purpose, 24.12: other curves the edge cuts come in cut to it as polylines through points along them.)
  const eP = only(v.ents, "pline").filter((p) => p.pts.some((q) => q[0] < -6));
  check("an ellipse the window's side cuts: the half in the window, as a polyline along it", eP.length >= 1 && eP.every((p) => p.pts.every((q) => q[0] >= -7.5 - 1e-9 && Math.abs(((q[0] + 7.5) / 2) ** 2 + ((q[1] - 6) / 1) ** 2 - 1) < 1e-3)) && eP.some((p) => p.pts.some((q) => near(q[0], -5.5, 1e-3))), eP.map((p) => p.pts.length));
  check("a circle the window's edges cut: its part in the window, as arcs ending on the edges", arcs.length >= 1 && arcs.every((a) => nearV(a.c, [17, 0]) && [a.a0, (a.a0 + a.a1) / 2, a.a1].every((t) => inWin([17 + 2 * Math.cos(t), 2 * Math.sin(t)]))) && arcs.some((a) => near(17 + 2 * Math.cos(a.a0), 17.5) || near(17 + 2 * Math.cos(a.a1), 17.5)) && !r.left["curves a sheet's view cuts through (left out of the view)"], { arcs, left: r.left });
  check("a turned view: put in turned as much", near(views[1].rot, Math.PI / 2), views[1]);
  // (Changed on purpose, 24.12: views at a slant are drawn now - only one looking along the drawing is a frame.)
  check("a view from the side, edge on to the drawing: its frame only, said", r.left["sheet views looking along the drawing (their frames drawn)"] === 1, r.left);
}

// A view at a slant (isometric: looking along (-1, 1, -1), from (1, -1, 1)): the flat drawing seen that way. The
// view's x runs along (1, 1, 0)/√2, its y up along (-1, 1, 2)/√6 - so a point (x, y) is at ((x + y)/√2, (y - x)/√6).
{
  const r = drawingToDraft(
    db(
      [
        E("CIRCLE", { center: P(0, 0), radius: 5 }),
        E("LINE", { startPoint: P(0, 0), endPoint: P(10, 0) }),
        E("ARC", { center: P(0, 0), radius: 3, startAngle: 0, endAngle: Math.PI / 2 }),
        E("TEXT", { text: "A", startPoint: P(1, 1), textHeight: 1 }),
      ],
      {
        tables: {
          LAYER: { entries: [{ name: "0", colorIndex: 7, lineType: "Continuous", lineweight: 31, plotFlag: 1 }] },
          BLOCK_RECORD: { entries: [{ name: "*Paper_Space", handle: "P1", entities: [E("VIEWPORT", { viewportCenter: P(100, 100), width: 120, height: 80, viewportId: 2, status: 1, displayCenter: P(0, 0), viewHeight: 40, viewDirection: P(1, -1, 1), targetPoint: P(0, 0, 0) })] }] },
        },
        objects: { LAYOUT: [{ layoutName: "Izo", paperSpaceTableId: "P1" }] },
      },
    ),
    id,
  );
  const sheet = only(r.ents, "insert").find((i) => r.blocks[i.block]?.description === "Izo");
  const view = sheet ? only(r.blocks[sheet.block].ents, "insert")[0] : undefined;
  const v = view ? r.blocks[view.block].ents : [];
  const [s2, s6] = [Math.SQRT2, Math.sqrt(6)];
  const ln = only(v, "line")[0];
  check("isometric view: a line from (0, 0) to (10, 0) runs to (10/√2, -10/√6)", !!ln && nearV(ln.a, [0, 0]) && nearV(ln.b, [10 / s2, -10 / s6]), ln);
  const el = only(v, "ellipse");
  const circ = el.find((e) => e.a0 === undefined);
  check("…a circle r 5: an ellipse, 5 across and 5/√3 high, level", !!circ && near(circ.rx, 5) && near(circ.ry, 5 / Math.sqrt(3)) && near(Math.abs(Math.sin(circ.rot)), 0) && nearV(circ.c, [0, 0]), circ);
  // The arc's ends: (3, 0) and (0, 3) seen - (3/√2, -3/√6) and (3/√2, 3/√6).
  const arc = el.find((e) => e.a0 !== undefined);
  const at = (e: any, t: number) => [e.c[0] + e.rx * Math.cos(t) * Math.cos(e.rot) - e.ry * Math.sin(t) * Math.sin(e.rot), e.c[1] + e.rx * Math.cos(t) * Math.sin(e.rot) + e.ry * Math.sin(t) * Math.cos(e.rot)];
  const ends = arc ? [at(arc, arc.a0!), at(arc, arc.a1!)] : [];
  const mid = arc ? at(arc, (arc.a0! + (arc.a1! < arc.a0! ? arc.a1! + 2 * Math.PI : arc.a1!)) / 2) : [];
  check("…a quarter arc r 3: an ellipse's arc from (3, 0) seen to (0, 3) seen, through its middle (3/√2·(1, 1)/… seen)", !!arc && nearV(ends[0], [3 / s2, -3 / s6]) && nearV(ends[1], [3 / s2, 3 / s6]) && nearV(mid, [3, 0]), { arc, ends, mid });
  // (Changed on purpose, 25.12: texts are drawn in a slanted view, squeezed and leaning as the drawing's plane is.)
  // The drawing's x seen: (1/√2, -1/√6), long √(2/3); its y: (1/√2, 1/√6). So the text runs at -30°, its letters
  // (area seen: 1/√3) 1/√3 ÷ √(2/3) = 1/√2 high, √(2/3) ÷ 1/√2 = 2/√3 wide for that, leaning by atan(1/√3) = 30°.
  const tx = only(v, "text")[0] as any;
  check("…the text on it: where it stands, at -30°, 1/√2 high, 2/√3 wide, leaning 30°", !!tx && nearV(tx.p, [2 / s2, 0]) && near(tx.rot, -Math.PI / 6) && near(tx.h, 1 / s2) && near(tx.wide, 2 / Math.sqrt(3)) && near(tx.lean, Math.PI / 6) && !Object.keys(r.left).length, { tx, left: r.left });
  // The corners of its box: the drawing's box, seen.
  const seen = ([x, y]: number[]) => [(x + y) / s2, (y - x) / s6];
  const flat = textBox({ p: [1, 1], text: "A", h: 1 }), box = tx ? textBox(tx) : [];
  check("…and its box: that of the text on the drawing, seen", box.length === 4 && box.every((q, i) => nearV(q, seen(flat[i]))), { box, want: flat.map(seen) });
  const d = { ...emptyDraft(), ents: [tx] };
  check("…drawn so on the screen, and written so to DXF (width factor 41, lean 51)", / skewX\(-30\) scale\(1\.1547\d* 1\)/.test(drawingBody(d, { lwScale: null, px: 1 } as any)) && /\n\s*41\n1\.15470?\d*\n\s*51\n30/.test(draftToDXF(d)), draftToDXF(d).match(/TEXT[\s\S]{0,260}/)?.[0]);
}

// What a view's edge cuts: hatches, dimensions, blocks, texts, endless lines.
const sheetOf = (ents: any[], vp: Record<string, unknown>, more: any[] = []) => {
  const r = drawingToDraft(
    db(ents, {
      tables: {
        LAYER: { entries: [{ name: "0", colorIndex: 7, lineType: "Continuous", lineweight: 31, plotFlag: 1 }] },
        BLOCK_RECORD: { entries: [{ name: "*Paper_Space", handle: "P1", entities: [E("VIEWPORT", { viewportCenter: P(100, 100), width: 100, height: 60, viewportId: 2, status: 1, displayCenter: P(0, 0), viewHeight: 60, viewDirection: P(0, 0, 1), ...vp })] }, ...more] },
      },
      objects: { LAYOUT: [{ layoutName: "Ark", paperSpaceTableId: "P1" }] },
    }),
    id,
  );
  const sheet = only(r.ents, "insert").find((i) => r.blocks[i.block]?.description === "Ark");
  const view = sheet ? only(r.blocks[sheet.block].ents, "insert")[0] : undefined;
  return { r, v: view ? r.blocks[view.block].ents : [] };
};
const hatch = (o: Record<string, unknown>, pts: number[][]) => E("HATCH", { boundaryPaths: [{ boundaryPathTypeFlag: 2, vertices: pts.map(([x, y]) => ({ x, y })), isClosed: true }], ...o });
{
  // (The window: 50 either way across, 30 up and down.)
  const { r, v } = sheetOf(
    [
      hatch({ solidFill: 1, patternName: "SOLID" }, [[40, -10], [70, -10], [70, 10], [40, 10]]),
      hatch({ solidFill: 0, patternName: "ANSI31", patternScale: 1 }, [[-200, 20], [200, 20], [200, 90], [-200, 90]]),
      hatch({ solidFill: 1, patternName: "SOLID" }, [[60, -10], [70, -10], [70, 10], [60, 10]]),
      E("DIMENSION", { dimensionType: 0, rotationAngle: 0, subDefinitionPoint1: P(-90, -20), subDefinitionPoint2: P(30, -20), definitionPoint: P(30, -25), measurement: 120, text: "" }),
      E("INSERT", { name: "Prog", insertionPoint: P(-45, 0), xScale: 1, yScale: 1, rotation: 0 }),
      E("INSERT", { name: "Prog", insertionPoint: P(-200, 0), xScale: 1, yScale: 1, rotation: 0 }),
      E("TEXT", { text: "Bardzo długi podpis", startPoint: P(45, 5), textHeight: 2 }),
      E("TEXT", { text: "Poza", startPoint: P(60, 5), textHeight: 2 }),
    ],
    {},
    [{ name: "Prog", handle: "B1", basePoint: P(0, 0), entities: [E("LINE", { startPoint: P(-20, 0), endPoint: P(20, 0) }), E("CIRCLE", { center: P(10, 0), radius: 2 })] }],
  );
  const hs = only(v, "hatch"), solid = hs.filter((h) => h.pattern === "solid" && h.loops[0].length === 4), lined = hs.filter((h) => h.pattern !== "solid");
  const span = (l: number[][]) => [Math.min(...l.map((q) => q[0])), Math.max(...l.map((q) => q[0])), Math.min(...l.map((q) => q[1])), Math.max(...l.map((q) => q[1]))];
  const is = (l: number[][] | undefined, w: number[]) => !!l && span(l).every((x, i) => near(x, w[i]));
  check("a hatch the window's side cuts: cut to it; one all outside: not there", solid.length === 1 && is(solid[0].loops[0], [40, 50, -10, 10]), solid);
  check("…one over the whole window, none of its corners in it: the part in it, its pattern as it was", lined.length === 1 && is(lined[0].loops[0], [-50, 50, 20, 30]) && lined[0].angle === (only(r.ents, "hatch").find((h) => h.pattern !== "solid") as any).angle, lined);
  const lines = only(v, "line");
  check("a dimension it cuts: its line up to the edge, its number, its one arrow in the window", lines.some((l) => [l.a, l.b].some((q) => nearV(q, [-50, -25]))) && only(v, "text").some((t) => t.text === "120") && hs.filter((h) => h.loops[0].length === 3).length === 1 && !only(v, "dim").length, { lines, t: only(v, "text") });
  check("a block it cuts: its line to the edge, its circle whole; the one outside not there", lines.some((l) => nearV(l.a, [-50, 0]) && nearV(l.b, [-25, 0])) && only(v, "circle").length === 1 && nearV(only(v, "circle")[0].c, [-35, 0]) && !only(v, "insert").length, { lines, c: only(v, "circle") });
  check("a text that starts in it: there, whole; one outside: not", only(v, "text").some((t) => t.text === "Bardzo długi podpis") && !only(v, "text").some((t) => t.text === "Poza"), only(v, "text"));
  check("…and nothing said to be missing", !Object.keys(r.left).length, r.left);
}
// Hatches, dimensions and blocks seen from a slant (isometric, as above).
{
  const [s2, s6] = [Math.SQRT2, Math.sqrt(6)];
  const { r, v } = sheetOf(
    [
      hatch({ solidFill: 1, patternName: "SOLID" }, [[0, 0], [10, 0], [10, 10], [0, 10]]),
      hatch({ solidFill: 0, patternName: "ANSI31", patternScale: 1 }, [[0, 0], [10, 0], [10, 10], [0, 10]]),
      E("DIMENSION", { dimensionType: 0, rotationAngle: 0, subDefinitionPoint1: P(0, 0), subDefinitionPoint2: P(10, 0), definitionPoint: P(10, -5), measurement: 10, text: "" }),
      E("INSERT", { name: "Prog", insertionPoint: P(0, 0), xScale: 1, yScale: 1, rotation: 0 }),
    ],
    { viewDirection: P(1, -1, 1), targetPoint: P(0, 0, 0) },
    [{ name: "Prog", handle: "B1", basePoint: P(0, 0), entities: [E("LINE", { startPoint: P(0, 3), endPoint: P(6, 3) })] }],
  );
  const sq = only(v, "hatch").find((h) => h.loops[0].length === 4);
  check("a hatch from a slant: its outline as seen", !!sq && [[0, 0], [10 / s2, -10 / s6], [20 / s2, 0], [10 / s2, 10 / s6]].every((w, i) => nearV(sq.loops[0][i], w)), sq);
  // Lines at 45° of the drawing run along (1, 1): level in this view, 3.175 apart → 3.175·√2/√6... each square to it.
  const level = only(v, "line").filter((l) => near(l.a[1], l.b[1]) && Math.abs(l.a[0] - l.b[0]) > 0.5);
  const ys = [...new Set(level.map((l) => l.a[1].toFixed(6)))].map(Number).sort((a, b) => a - b);
  check("…its pattern's lines as seen: 45° ones level, evenly apart, inside the outline", level.length >= 3 && ys.slice(2).every((y, i) => near(y - ys[i + 1], ys[i + 1] - ys[i], 1e-5)) && level.every((l) => Math.abs(l.a[1]) <= 10 / s6 + 1e-6), { ys });
  check("…a dimension: its line from (0, -5) seen to (10, -5) seen, its number, two arrows", only(v, "line").some((l) => nearV(l.a, [-5 / s2, -5 / s6]) && nearV(l.b, [5 / s2, -15 / s6])) && only(v, "text").some((t) => t.text === "10") && only(v, "hatch").filter((h) => h.loops[0].length === 3).length === 2, only(v, "line").slice(0, 6));
  check("…a block: its line as seen", only(v, "line").some((l) => nearV(l.a, [3 / s2, 3 / s6]) && nearV(l.b, [9 / s2, -3 / s6])) && !Object.keys(r.left).length, r.left);
}
// In perspective, from (0, -10, 10) at (0, 0, 0): a point (x, y) is 1 + y/20 as far as the point looked at, seen at
// (x, y/√2) over that. (The view's height is taken at the point looked at - worked out from the format's description,
// not checked on a file made with such a view.)
{
  const { r, v } = sheetOf(
    [E("LINE", { startPoint: P(4, 20), endPoint: P(0, -10) }), E("CIRCLE", { center: P(0, 0), radius: 5 }), E("LINE", { startPoint: P(3, 0), endPoint: P(3, -300) }), E("TEXT", { text: "B", startPoint: P(0, 20), textHeight: 2 })],
    { viewDirection: P(0, -10, 10), targetPoint: P(0, 0, 0), statusBitFlags: 1 },
  );
  const s2 = Math.SQRT2;
  const ls = only(v, "line");
  check("in perspective: a line's ends drawn nearer or further, as they are", ls.some((l) => nearV(l.a, [2, 10 / s2]) && nearV(l.b, [0, -20 / s2])), ls);
  const c = only(v, "pline").find((p) => p.pts.length > 40);
  check("…a circle: its far side 4/√2·… and its near side as seen (y 5 → 5/√2/1.25, y -5 → -5/√2/0.75)", !!c && near(Math.max(...c.pts.map((q) => q[1])), 5 / s2 / 1.25, 1e-2) && near(Math.min(...c.pts.map((q) => q[1])), -5 / s2 / 0.75, 1e-2), c && [Math.max(...c.pts.map((q) => q[1])), Math.min(...c.pts.map((q) => q[1]))]);
  // One that runs under the eye and behind it: from (3, 0) down to the window's edge, never back from above.
  const down = ls.find((l) => nearV(l.a, [3, 0]));
  check("…a line that runs behind the eye: only what is in front, down to the window's edge", !!down && near(down.b[1], -30) && ls.length === 2, ls);
  // At (0, 20), twice as far: half as wide a step along, and up a step y/√2 over 1 + y/20 → 1/√2 ÷ 4.
  const t = only(v, "text")[0] as any;
  check("…a text twice as far: its letters 1/(4√2) as high, half as wide", !!t && nearV(t.p, [0, 10 / s2]) && near(t.h, 2 / (4 * s2), 1e-2) && near(t.h * (t.wide ?? 1), 1, 1e-2) && !Object.keys(r.left).length, { t, left: r.left });
}
console.log(failed ? `${failed} failed, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
