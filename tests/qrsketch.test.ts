// A QR code drawn in a sketch: its outlines, filled again (even-odd, as an extrude reads loops), must read back
// with a QR reader as the same text; cells touching at a corner stay apart; straight runs leave corners only.
import jsQR from "jsqr";
import { gridOutlines, qrModules } from "../src/sketch/qrOutline";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  ok ? passed++ : failed++;
  console.log(ok ? "ok  " : "FAIL", name, typeof info === "string" ? info : JSON.stringify(info));
};

/** Is (x, y) inside the loops, by the even-odd rule? */
const inside = (loops: [number, number][][], x: number, y: number) => {
  let n = 0;
  for (const l of loops)
    for (let i = 0; i < l.length; i++) {
      const a = l[i];
      const b = l[(i + 1) % l.length];
      if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) n++;
    }
  return n % 2 === 1;
};
const area = (l: [number, number][]) => l.reduce((s, p, i) => s + p[0] * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * p[1], 0) / 2;

for (const text of ["https://example.org/part/42", "Kątownik 30×30×3", "x"]) {
  const grid = qrModules(text, "M")!;
  const n = grid.length;
  const loops = gridOutlines(grid);
  // Filled again from the outlines alone, then read by a camera's decoder.
  const px = 6;
  const quiet = 4;
  const w = (n + 2 * quiet) * px;
  const img = new Uint8ClampedArray(w * w * 4).fill(255);
  let same = true;
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      const on = inside(loops, c + 0.5, n - 1 - r + 0.5);
      if (on !== grid[r][c]) same = false;
      if (!on) continue;
      for (let dy = 0; dy < px; dy++)
        for (let dx = 0; dx < px; dx++) {
          const o = (((r + quiet) * px + dy) * w + (c + quiet) * px + dx) * 4;
          img[o] = img[o + 1] = img[o + 2] = 0;
        }
    }
  const read = jsQR(img, w, w);
  check(`"${text}": the outlines fill exactly the dark modules`, same, `${n}×${n}, ${loops.length} loops`);
  check(`"${text}": read back by a QR reader`, read?.data === text, read?.data ?? "nothing read");
}

// Two cells touching at a corner: two squares, not one figure-eight.
{
  const loops = gridOutlines([
    [true, false],
    [false, true],
  ]);
  check("cells meeting at a corner: two loops of 4 corners", loops.length === 2 && loops.every((l) => l.length === 4), loops);
}
// A ring: the outline anticlockwise, the hole clockwise; a 3×1 bar: 4 corners only.
{
  const loops = gridOutlines([
    [true, true, true],
    [true, false, true],
    [true, true, true],
  ]);
  const areas = loops.map(area).sort((a, b) => a - b);
  check("a ring: outline (9) and hole (-1)", loops.length === 2 && areas[0] === -1 && areas[1] === 9, areas);
  const bar = gridOutlines([[true, true, true]]);
  check("a bar of 3 cells: one loop of 4 corners", bar.length === 1 && bar[0].length === 4, bar);
}
check("text too long for a QR code: none", qrModules("x".repeat(5000), "H") === null);

console.log(failed ? `${failed} FAILED, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
