// Where a body is cut into pieces: a big panel into sheets that fit a saw or a CNC's bed, a shape into layers to cut
// from sheet and stack. Only the cut positions here; the engine cuts. Our own.

/** Cuts along one side `size` long so no piece is longer than `most`: all alike (`equal`), or full lengths and the
 *  rest last. The positions from 0, the ends left out. */
export function cutsAlong(size: number, most: number, equal: boolean): number[] {
  if (!(most > 0)) throw new Error("The sheet needs a size");
  const n = Math.max(1, Math.ceil(size / most - 1e-9));
  const out: number[] = [];
  for (let i = 1; i < n; i++) out.push(equal ? (size * i) / n : most * i);
  return out;
}

/** Which way a sheet of `w` × `h` goes over sides `a` × `b` (both sides biggest first) to need the fewest pieces;
 *  the most along each. */
export function sheetWay(a: number, b: number, w: number, h: number): { alongA: number; alongB: number; count: number } {
  const n = (x: number, m: number) => Math.max(1, Math.ceil(x / m - 1e-9));
  const one = { alongA: w, alongB: h, count: n(a, w) * n(b, h) };
  const two = { alongA: h, alongB: w, count: n(a, h) * n(b, w) };
  return two.count < one.count ? two : one;
}

/** The layers from `from` to `to`, `thick` each (the last one whole, past the end if it must). */
export function layersOf(from: number, to: number, thick: number): number[] {
  if (!(thick > 0)) throw new Error("The layers need a thickness");
  const n = Math.ceil((to - from) / thick - 1e-9);
  if (n > 400) throw new Error(`That is ${n} layers: thicker ones, at most 400`);
  return Array.from({ length: Math.max(1, n) }, (_, i) => from + i * thick);
}
