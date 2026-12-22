// A QR code as sketch outlines: the dark modules joined into closed loops (an outline each, its holes as loops of
// their own), ready to extrude - raised, or cut into a face.

import qrcode from "qrcode-generator";

// Text as UTF-8 (the library's default is one byte a character: Polish letters came out wrong on a phone's camera).
qrcode.stringToBytes = (s: string) => Array.from(new TextEncoder().encode(s));

export type QrLevel = "L" | "M" | "Q" | "H";

/** The modules of `text`'s QR code (true: dark), row 0 at the top. Null when the text does not fit a QR code. */
export function qrModules(text: string, level: QrLevel = "M"): boolean[][] | null {
  try {
    const q = qrcode(0, level);
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => q.isDark(r, c)));
  } catch {
    return null;
  }
}

/**
 * The outlines of the dark cells of `grid` (row 0 at the top), in grid units with y up and (0, 0) at the
 * bottom-left corner: each loop closed (its first point not repeated), corners only. Outlines run
 * anticlockwise, holes clockwise. Cells touching only at a corner are kept apart (each its own outline).
 */
export function gridOutlines(grid: boolean[][]): [number, number][][] {
  const rows = grid.length;
  const dark = (r: number, c: number) => r >= 0 && r < rows && c >= 0 && c < (grid[r]?.length ?? 0) && grid[r][c];
  // Boundary edges, dark on the left, as from-vertex → to-vertex; vertices (x, y) with y counted up from the bottom.
  const key = (x: number, y: number) => `${x},${y}`;
  const out = new Map<string, [number, number][]>();
  const add = (a: [number, number], b: [number, number]) => {
    const k = key(a[0], a[1]);
    (out.get(k) ?? out.set(k, []).get(k)!).push(b);
  };
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < (grid[r]?.length ?? 0); c++) {
      if (!grid[r][c]) continue;
      const y0 = rows - 1 - r;
      const y1 = y0 + 1;
      if (!dark(r + 1, c)) add([c, y0], [c + 1, y0]); // bottom, left to right
      if (!dark(r, c + 1)) add([c + 1, y0], [c + 1, y1]); // right, up
      if (!dark(r - 1, c)) add([c + 1, y1], [c, y1]); // top, right to left
      if (!dark(r, c - 1)) add([c, y1], [c, y0]); // left, down
    }
  const loops: [number, number][][] = [];
  for (;;) {
    const startKey = [...out.keys()].find((k) => out.get(k)!.length);
    if (!startKey) break;
    const [sx, sy] = startKey.split(",").map(Number);
    const pts: [number, number][] = [[sx, sy]];
    let at: [number, number] = [sx, sy];
    let dir: [number, number] | null = null;
    for (let guard = 0; guard < 1e7; guard++) {
      const k = key(at[0], at[1]);
      const nexts = out.get(k)!;
      let i = 0;
      if (nexts.length > 1 && dir) {
        // Two ways on (cells meeting at a corner): turn left, round the dark cell on the left, so it stays its own.
        const turn = (b: [number, number]) => {
          const d = [b[0] - at[0], b[1] - at[1]];
          return dir![0] * d[1] - dir![1] * d[0]; // > 0: left, < 0: right
        };
        i = nexts.reduce((best, b, j) => (turn(b) > turn(nexts[best]) ? j : best), 0);
      }
      const b = nexts.splice(i, 1)[0];
      dir = [b[0] - at[0], b[1] - at[1]];
      at = b;
      if (at[0] === sx && at[1] === sy) break;
      pts.push(at);
    }
    // Corners only: points in a straight run dropped.
    const n = pts.length;
    const corners = pts.filter((p, j) => {
      const a = pts[(j - 1 + n) % n];
      const b = pts[(j + 1) % n];
      return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) !== 0;
    });
    if (corners.length >= 4) loops.push(corners);
  }
  return loops;
}
