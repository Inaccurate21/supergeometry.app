// A sheet's flat pattern as a DXF file: its outline (lines and arcs, holes too) on CUT, bend lines on BEND_UP /
// BEND_DOWN (dashed), and a bend table under it (number, which way, angle, inside radius, allowance), with the
// sheet's thickness, K-factor and flat size. The same curves also go into a sketch (flatEntities).

import type { SketchEntity, Vec2 } from "../doc/types";
import type { FlatPattern } from "../kernel/sheetMetal";
import { entityPrims } from "../sketch/curves";
import { flatCurves } from "../sketch/flatCurves";
import { primDXF } from "./dxf";

const n = (v: number) => (Math.abs(v) < 1e-12 ? "0" : String(Math.round(v * 1e6) / 1e6));
const f2 = (v: number) => (Math.round(v * 100) / 100).toString();

/** The outline as lines and arcs, the bend lines as construction lines (ids from `id`), moved by `at`. */
export function flatEntities(flat: FlatPattern, id: () => string, at: Vec2 = [0, 0]): { outline: SketchEntity[]; bends: SketchEntity[] } {
  // (flatCurves puts the runs' corner at `at`: the pattern's own corner is at 0, 0 already.)
  const outline = flatCurves(flat.edges, () => id(), at);
  const bends = flat.bends.map((b) => ({ id: id(), kind: "line", a: [b.a[0] + at[0], b.a[1] + at[1]], b: [b.b[0] + at[0], b.b[1] + at[1]], construction: true }) as SketchEntity);
  return { outline, bends };
}

/** The rows of the bend table (also shown in the app). */
export function bendRows(flat: FlatPattern): string[][] {
  return flat.bends.map((b, i) => [String(i + 1), b.up ? "UP" : "DOWN", `${f2(b.angle)}°`, `R${f2(b.radius)}`, f2(b.allowance)]);
}

export function flatToDXF(flat: FlatPattern, title = ""): string {
  let k = 0;
  const { outline } = flatEntities(flat, () => `e${k++}`);
  const body: string[] = [];
  for (const e of outline) for (const p of entityPrims(e)) body.push(...primDXF(p, "CUT"));
  for (const b of flat.bends) body.push("0", "LINE", "8", b.up ? "BEND_UP" : "BEND_DOWN", "6", "DASHED", "10", n(b.a[0]), "20", n(b.a[1]), "30", "0", "11", n(b.b[0]), "21", n(b.b[1]), "31", "0");
  // Labels on the bend lines, the table under the pattern.
  const text = (x: number, y: number, h: number, s: string) => body.push("0", "TEXT", "8", "NOTES", "10", n(x), "20", n(y), "30", "0", "40", n(h), "1", s);
  const h = Math.max(2, Math.min(flat.size[0], flat.size[1]) / 40);
  flat.bends.forEach((b, i) => text((b.a[0] + b.b[0]) / 2 + h / 2, (b.a[1] + b.b[1]) / 2, h, `B${i + 1}`));
  let y = -h * 2;
  const line = (s: string) => (text(0, y, h, s), (y -= h * 1.6));
  if (title) line(title);
  line(`THICKNESS ${f2(flat.thickness)}  K-FACTOR ${f2(flat.k)}  FLAT ${f2(flat.size[0])} x ${f2(flat.size[1])}`);
  if (flat.bends.length) {
    line("BEND  DIRECTION  ANGLE  INSIDE R  ALLOWANCE");
    for (const r of bendRows(flat)) line(`B${r[0]}    ${r[1].padEnd(9)}${r[2].padEnd(7)}${r[3].padEnd(10)}${r[4]}`);
  }
  return [
    "0", "SECTION", "2", "HEADER",
    "9", "$ACADVER", "1", "AC1009",
    "9", "$INSUNITS", "70", "4",
    "9", "$MEASUREMENT", "70", "1",
    "0", "ENDSEC",
    "0", "SECTION", "2", "TABLES",
    "0", "TABLE", "2", "LTYPE", "70", "2",
    "0", "LTYPE", "2", "CONTINUOUS", "70", "0", "3", "Solid line", "72", "65", "73", "0", "40", "0.0",
    "0", "LTYPE", "2", "DASHED", "70", "0", "3", "__ __ __", "72", "65", "73", "2", "40", "6.0", "49", "4.0", "49", "-2.0",
    "0", "ENDTAB",
    "0", "TABLE", "2", "LAYER", "70", "4",
    "0", "LAYER", "2", "CUT", "70", "0", "62", "7", "6", "CONTINUOUS",
    "0", "LAYER", "2", "BEND_UP", "70", "0", "62", "1", "6", "DASHED",
    "0", "LAYER", "2", "BEND_DOWN", "70", "0", "62", "5", "6", "DASHED",
    "0", "LAYER", "2", "NOTES", "70", "0", "62", "3", "6", "CONTINUOUS",
    "0", "ENDTAB",
    "0", "ENDSEC",
    "0", "SECTION", "2", "ENTITIES",
    ...body,
    "0", "ENDSEC",
    "0", "EOF",
    "",
  ].join("\n");
}
